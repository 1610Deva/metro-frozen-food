"""Jalankan dari folder ai-service: python -m eval.evaluate

Pemilihan konfigurasi memakai 5-fold cross-validation pada data latih; data uji hanya untuk melaporkan.
Augmentasi hanya masuk ke bagian latih, validasi selalu kalimat asli.
"""
from collections import Counter

from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, recall_score
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import StratifiedKFold
from sklearn.naive_bayes import MultinomialNB

from app import repository
from app.assistant import ml_intent as M, router
from app.assistant.intent import classify
from app.assistant.retriever import BM25, faq_docs
from app.config import settings

train, test = M.read("intent_train.csv"), M.read("intent_test.csv")
team = M.read("intent_test_tim.csv")
held_out = [t for t, _ in test + team]
assert not {t for t, _ in train} & set(held_out), "data latih dan uji tumpang tindih"
products = repository.load_catalog().products
rules = lambda texts, _: [classify(t, products)[0] for t in texts]


def ml(augmented, **kw):
    def run(texts, fit_rows):
        extra = M.augment(forbidden=held_out + list(texts)) if augmented else []
        model = M.build(fit_rows + extra, **kw)
        return list(model.predict(list(texts)))
    return run


def hybrid(threshold):
    def run(texts, fit_rows):
        model = M.build(fit_rows + M.augment(forbidden=held_out + list(texts)), **M.BEST)

        def predict(t):
            p = model.predict_proba([t])[0]
            return str(model.classes_[p.argmax()]), p.max()
        return [router.classify(t, products, threshold=threshold, predict=predict)[0] for t in texts]
    return run


def cross_val(run):
    texts, y = [t for t, _ in train], [i for _, i in train]
    pred = [None] * len(y)
    for fit, val in StratifiedKFold(5, shuffle=True, random_state=42).split(texts, y):
        for i, p in zip(val, run([texts[i] for i in val], [train[i] for i in fit])):
            pred[i] = p
    return f1_score(y, pred, average="macro", zero_division=0)


def scores(rows, run):
    y, p = [i for _, i in rows], run([t for t, _ in rows], train)
    return (accuracy_score(y, p), f1_score(y, p, average="macro", zero_division=0),
            recall_score(y, p, labels=["eskalasi_owner"], average="macro", zero_division=0))


def main():
    print("Distribusi kelas latih asli :", dict(Counter(i for _, i in train)))
    print("Setelah augmentasi          :", dict(Counter(i for _, i in train + M.augment(forbidden=held_out))))

    print("\nTUNING (macro F1, 5-fold CV pada data latih)")
    grid = {(n, c): cross_val(ml(True, ngram_range=n, C=c)) for n in ((2, 4), (3, 5), (2, 5)) for c in (1, 10, 30)}
    for (n, c), s in sorted(grid.items(), key=lambda x: -x[1]):
        print(f"  ngram={n} C={c:<3} {s:.3f}")
    print("Ambang keyakinan hybrid:", "  ".join(f"{t}={cross_val(hybrid(t)):.3f}" for t in (0.4, 0.5, 0.6, 0.7)))

    configs = {
        "A. Aturan (regex)": rules,
        "B. TF-IDF + LogReg": ml(False),
        "C. TF-IDF + Naive Bayes": ml(False, estimator=MultinomialNB()),
        "D. B + augmentasi": ml(True),
        "E. D + tuning": ml(True, **M.BEST),
        "F. Hybrid aturan + E (dipakai)": hybrid(router.THRESHOLD),
    }
    sets = [("intent_test.csv", test)] + ([("intent_test_tim.csv (ditulis tim)", team)] if team else [])
    for name, rows in sets:
        print(f"\nINTENT (latih asli={len(train)}, uji={len(rows)}) - {name}")
        print(f"{'konfigurasi':34}{'CV F1':>8}{'accuracy':>10}{'macro F1':>10}{'recall eskalasi':>17}")
        for label, run in configs.items():
            acc, f1, esc = scores(rows, run)
            print(f"{label:34}{cross_val(run):8.3f}{acc:10.3f}{f1:10.3f}{esc:17.3f}")

    docs, queries = faq_docs(settings.data_dir / "faq.md"), M.read_csv("retrieval_test.csv")
    vec = M.TfidfVectorizer(preprocessor=M.normalize, analyzer="char_wb", ngram_range=(3, 5))
    matrix = vec.fit_transform([d["title"] + " " + d["text"] for d in docs])
    bm25 = BM25(docs)

    def by_tfidf(q):
        sims = cosine_similarity(vec.transform([q]), matrix)[0]
        return [docs[i]["id"] for i in sims.argsort()[::-1]]

    print(f"\nRETRIEVAL FAQ (dokumen={len(docs)}, query={len(queries)})")
    print(f"{'konfigurasi':34}{'hit@1':>8}{'hit@3':>8}")
    for name, search in (("A. BM25 + sinonim", lambda q: [d["id"] for d in bm25.search(q, 3)]), ("B. TF-IDF char cosine", by_tfidf)):
        ranked = [(r["doc"], search(r["query"])) for r in queries]
        print(f"{name:34}" + "".join(f"{sum(d in got[:k] for d, got in ranked) / len(ranked):8.3f}" for k in (1, 3)))


if __name__ == "__main__":
    main()
