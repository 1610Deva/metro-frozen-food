import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

import Header from "../components/Header";
import Footer from "../components/Footer";
import CartDrawer from "../components/CartDrawer";
import CatalogResults from "../components/CatalogResults";
import CatalogCategoryFilter from "../components/CatalogCategoryFilter";
import CatalogToolbar from "../components/CatalogToolbar";
import DataState from "../components/DataState";
import Icon from "../components/Icon";

import { getCategories } from "../services/category.service";
import { adaptCategory } from "../utils/catalog.adapter";
import { readCatalogFilters, buildCatalogParams } from "../utils/catalog-query";

import "./CatalogPage.css";

export default function CatalogPage() {
  const [categories, setCategories] = useState([]);
  const [categoryStatus, setCategoryStatus] = useState("loading");
  const [categoryError, setCategoryError] = useState("");
  const [categoryRequestVersion, setCategoryRequestVersion] = useState(0);

  const [searchParams, setSearchParams] = useSearchParams();

  const {
    categoryId: selectedCategoryId,
    search,
    sort,
  } = readCatalogFilters(searchParams);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCategories() {
      try {
        const data = await getCategories({
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setCategories(data.map(adaptCategory));
        setCategoryStatus("success");
      } catch (error) {
        if (controller.signal.aborted) return;

        setCategoryError(error.message || "Gagal memuat kategori.");

        setCategoryStatus("error");
      }
    }

    loadCategories();

    return () => controller.abort();
  }, [categoryRequestVersion]);

  function retryCategories() {
    setCategoryStatus("loading");
    setCategoryError("");
    setCategoryRequestVersion((version) => version + 1);
  }

  function updateFilters(changes) {
    const nextParams = buildCatalogParams({
      categoryId: selectedCategoryId,
      search,
      sort,
      ...changes,
    });

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams);
    }
  }

  function handleSearch(term) {
    updateFilters({ search: term });
  }

  function handleCategoryChange(categoryId) {
    updateFilters({ categoryId });
  }

  function handleSortChange(nextSort) {
    updateFilters({ sort: nextSort });
  }

  function clearFilters() {
    updateFilters({
      categoryId: "",
      search: "",
    });
  }

  const selectedCategory = categories.find(
    (category) => category.id === selectedCategoryId,
  );

  const hasFilters = Boolean(selectedCategoryId || search);

  return (
    <>
      <Header />

      <main className="catalog-page">
        <div className="container">
          <nav className="catalog-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Beranda</Link>

            <Icon name="chevron" size={12} />

            <span aria-current="page">Produk</span>
          </nav>

          <section className="catalog-hero" aria-labelledby="catalog-title">
            <div className="catalog-hero-copy">
              <div className="eyebrow">01 / Katalog Metro</div>

              <h1 id="catalog-title">Semua Produk</h1>

              <p>
                Temukan lauk dan camilan frozen favorit untuk isi freezer di
                rumah.
              </p>
            </div>

            <div className="catalog-hero-art" aria-hidden="true">
              <div className="catalog-hero-halo" />

              <span className="catalog-decor catalog-decor-one">+</span>

              <span className="catalog-decor catalog-decor-two">✳</span>

              <img
                className="catalog-art-sosis"
                src="/images/sosis.svg"
                alt=""
              />

              <img
                className="catalog-art-nugget"
                src="/images/nugget.svg"
                alt=""
              />

              <span className="catalog-hero-index">Pilihan Metro</span>
            </div>
          </section>

          <div className="catalog-category-wrapper">
            {categoryStatus === "loading" ? (
              <DataState
                status="loading"
                variant="categories"
                count={8}
                title="Memuat kategori..."
              />
            ) : categoryStatus === "error" ? (
              <DataState
                status="error"
                title="Kategori gagal dimuat"
                message={categoryError}
                actionLabel="Coba lagi"
                onAction={retryCategories}
              />
            ) : categories.length === 0 ? (
              <DataState
                status="empty"
                title="Belum ada kategori"
                message="Kategori produk belum tersedia."
              />
            ) : (
              <CatalogCategoryFilter
                categories={categories}
                selectedCategoryId={selectedCategoryId}
                onSelect={handleCategoryChange}
              />
            )}
          </div>

          <CatalogToolbar
            categories={categories}
            categoryStatus={categoryStatus}
            selectedCategoryId={selectedCategoryId}
            search={search}
            onSearch={handleSearch}
            onCategoryChange={handleCategoryChange}
            sort={sort}
            onSortChange={handleSortChange}
          />

          {hasFilters && (
            <div className="catalog-active-filters">
              <div className="catalog-filter-tags">
                {selectedCategoryId && (
                  <span>
                    Kategori:{" "}
                    {selectedCategory?.name ??
                      (categoryStatus === "success"
                        ? "Kategori tidak tersedia"
                        : "Kategori terpilih")}
                  </span>
                )}

                {search && <span>Pencarian: “{search}”</span>}
              </div>

              <button type="button" onClick={clearFilters}>
                Reset filter
                <Icon name="close" size={14} />
              </button>
            </div>
          )}

          <section
            className="catalog-results"
            id="catalog-results"
            aria-label="Daftar produk"
          >
            <CatalogResults
              key={JSON.stringify([selectedCategoryId, search, sort])}
              categoryId={selectedCategoryId || undefined}
              search={search}
              sort={sort}
              onClearFilters={clearFilters}
            />
          </section>
        </div>
      </main>

      <Footer showBranchDirectory />
      <CartDrawer />
    </>
  );
}
