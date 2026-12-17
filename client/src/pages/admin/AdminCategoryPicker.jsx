import Loading from "../../components/Loading";
import { useEffect, useId, useRef, useState } from "react";
import Icon from "../../components/Icon";
import { AdminButton } from "./AdminUi";
import { useCatalogRead } from "./useAdminCatalog";

function CategoryOptions({ id, value, allowAll, includeUncategorized, onSelect }) {
  const searchRef = useRef(null);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1, limit: 20 });
  const [active, setActive] = useState(-1);
  const { data, error, loading, reload } = useCatalogRead("categories", {
    ...query, ...((!allowAll || includeUncategorized) && { scope: "regular" }),
  });
  const searching = draft.trim() !== query.search;
  const results = searching ? [] : data?.items ?? [];
  const uncategorized = { id: "uncategorized", name: "Belum Dikategorikan" };
  const options = allowAll ? [
    { id: "", name: "Semua kategori" },
    ...(includeUncategorized && uncategorized.name.toLowerCase().includes(draft.trim().toLowerCase()) ? [uncategorized] : []),
    ...results,
  ] : results;
  const highlighted = options[active];

  useEffect(() => { searchRef.current?.focus(); }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = draft.trim();
      setQuery((previous) => search === previous.search ? previous : { ...previous, search, page: 1 });
    }, 400);
    return () => clearTimeout(timer);
  }, [draft]);
  const activeId = highlighted ? id + "-option-" + active : undefined;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => {
        if (!options.length) return -1;
        if (index === -1) return direction === 1 ? 0 : options.length - 1;
        return (index + direction + options.length) % options.length;
      });
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (highlighted) onSelect(highlighted);
    }
  }

  function pageBy(amount) {
    searchRef.current?.focus();
    setActive(-1);
    setQuery((previous) => ({ ...previous, page: previous.page + amount }));
  }

  return <div className="admin-category-popup">
    <input ref={searchRef} type="search" role="combobox" aria-label="Cari kategori di daftar"
      aria-autocomplete="list" aria-expanded="true" aria-controls={id + "-list"}
      aria-activedescendant={activeId}
      placeholder="Cari kategori…" maxLength={100} value={draft}
      onChange={(event) => { setDraft(event.target.value); setActive(-1); }} onKeyDown={keyDown} />
    <ul id={id + "-list"} role="listbox" aria-label="Pilihan kategori" aria-busy={loading || searching}>
      {options.map((option, index) => <li key={option.id} id={id + "-option-" + index} role="option"
        aria-selected={option.id === value} data-highlighted={index === active || undefined}
        onMouseDown={(event) => event.preventDefault()} onClick={() => onSelect(option)}>
        {option.name}{option.id === value && <Icon name="check" size={16} />}
      </li>)}
    </ul>
    {loading || searching ? <small><Loading variant="inline" message="Memuat kategori…" /></small> :
      error ? <div role="status"><small>Kategori gagal dimuat.</small> <AdminButton onClick={() => {
        searchRef.current?.focus();
        reload();
      }}>Coba lagi</AdminButton></div> :
      !results.length && <small role="status">Tidak ada kategori yang cocok.</small>}
    {!searching && data && data.meta.totalPages > 1 && <nav className="admin-catalog-inline" aria-label="Halaman pilihan kategori">
      <AdminButton disabled={query.page <= 1} onClick={() => pageBy(-1)}>Sebelumnya</AdminButton>
      <small>{query.page}/{data.meta.totalPages}</small>
      <AdminButton disabled={query.page >= data.meta.totalPages} onClick={() => pageBy(1)}>Berikutnya</AdminButton>
    </nav>}
  </div>;
}

export default function AdminCategoryPicker({ value, selectedName, error, onChange, allowAll = false, includeUncategorized = false }) {
  const id = useId();
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  function close() { setOpen(false); trigger.current?.focus(); }
  return <div className="admin-catalog-field admin-category-picker" data-admin-field="categoryId"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => {
      if (open && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    }}>
    <label htmlFor={id}>Kategori{allowAll ? "" : " *"}</label>
    {!allowAll && <input type="hidden" name="categoryId" value={value} />}
    <button id={id} ref={trigger} type="button" className="admin-category-trigger" aria-haspopup="listbox"
      aria-expanded={open} aria-controls={open ? id + "-list" : undefined}
      aria-invalid={Boolean(error)} aria-describedby={error ? id + "-error" : undefined}
      onClick={() => setOpen(!open)} onKeyDown={(event) => {
        if (!open && event.key === "ArrowDown") { event.preventDefault(); setOpen(true); }
      }}>
      <span>{value ? selectedName || "Kategori terpilih" : allowAll ? "Semua kategori" : "Pilih kategori"}</span>
      <Icon name="chevron" size={16} />
    </button>
    {error && <small id={id + "-error"}>{error}</small>}
    {open && <CategoryOptions id={id} value={value} allowAll={allowAll} includeUncategorized={includeUncategorized} onSelect={(option) => {
      onChange(option.id, option.name);
      close();
    }} />}
  </div>;
}
