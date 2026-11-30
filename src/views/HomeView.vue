<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useItems, DEFAULT_CATEGORY, PAGE_SIZE } from '../composables/useItems.js';
import { usePwaStatus } from '../composables/usePwaStatus.js';
import ItemCard from '../components/ItemCard.vue';
import StatusFeedback from '../components/StatusFeedback.vue';

const FAVORITES_IDS_KEY = 'ups_pwa_catalog_favorites';
const FAVORITES_CACHE_KEY = 'ups_pwa_catalog_favorite_items';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const {
  data,
  loading,
  error,
  status,
  total,
  currentPage,
  totalPages,
  pageSize,
  searchQuery,
  selectedCategory,
  activeQueryLabel,
  categories,
  fetchItems,
  scheduleSearch,
  searchNow,
  selectCategory,
  goToPage,
  resetFilters,
} = useItems();

const { isOnline } = usePwaStatus();

const storedIds = loadJson(FAVORITES_IDS_KEY, []);
const favoriteIds = ref(Array.isArray(storedIds) ? storedIds : []);
const favoriteItemsCache = ref(loadJson(FAVORITES_CACHE_KEY, {}));

const spotlightPool = ref([]);
const spotlightIndex = ref(0);
const selectedItem = ref(null);
const activeDialogImage = ref('');
const detailDialog = ref(null);
const showFavoritesOnly = ref(false);
const favoritesPage = ref(1);
const sortBy = ref('relevance');
const viewMode = ref('grid');

watch(
  data,
  (items) => {
    if (spotlightPool.value.length === 0 && items.length > 0) {
      spotlightPool.value = items.slice(0, 4);
      spotlightIndex.value = 0;
    }

    const nextCache = { ...favoriteItemsCache.value };
    let changed = false;
    items.forEach((item) => {
      if (favoriteIds.value.includes(item.id)) {
        nextCache[item.id] = item;
        changed = true;
      }
    });
    if (changed) {
      favoriteItemsCache.value = nextCache;
      try {
        localStorage.setItem(FAVORITES_CACHE_KEY, JSON.stringify(nextCache));
      } catch {
        // Ignora errores de cuota en almacenamiento local.
      }
    }
  },
  { immediate: true }
);

const activeSpotlight = computed(
  () => spotlightPool.value[spotlightIndex.value] || null
);

const spotlightDiscount = computed(() =>
  Math.round(Number(activeSpotlight.value?.discountPercentage ?? 0))
);

const favoriteProducts = computed(() => {
  const byId = new Map(data.value.map((item) => [item.id, item]));
  return favoriteIds.value
    .map((id) => byId.get(id) || favoriteItemsCache.value[id])
    .filter(Boolean);
});

function sortProducts(list) {
  if (sortBy.value === 'price-asc') {
    return [...list].sort((a, b) => Number(a.price ?? 0) - Number(b.price ?? 0));
  }
  if (sortBy.value === 'price-desc') {
    return [...list].sort((a, b) => Number(b.price ?? 0) - Number(a.price ?? 0));
  }
  if (sortBy.value === 'rating-desc') {
    return [...list].sort((a, b) => Number(b.rating ?? 0) - Number(a.rating ?? 0));
  }
  return list;
}

const displayedTotalPages = computed(() =>
  showFavoritesOnly.value
    ? Math.max(1, Math.ceil(favoriteProducts.value.length / PAGE_SIZE))
    : totalPages.value
);

const displayedPage = computed(() =>
  showFavoritesOnly.value
    ? Math.min(favoritesPage.value, displayedTotalPages.value)
    : currentPage.value
);

const displayedItems = computed(() => {
  if (showFavoritesOnly.value) {
    const sorted = sortProducts(favoriteProducts.value);
    const start = (displayedPage.value - 1) * PAGE_SIZE;
    return sorted.slice(start, start + PAGE_SIZE);
  }
  return sortProducts(data.value);
});

const displayedStatus = computed(() => {
  if (showFavoritesOnly.value) {
    return displayedItems.value.length === 0 ? 'empty' : 'success';
  }
  return status.value;
});

const displayedTotal = computed(() =>
  showFavoritesOnly.value ? favoriteProducts.value.length : total.value
);

const displayedQueryLabel = computed(() =>
  showFavoritesOnly.value ? 'Guardados' : activeQueryLabel.value
);

const paginationItems = computed(() => {
  const totalP = displayedTotalPages.value;
  const current = displayedPage.value;

  if (totalP <= 7) {
    return Array.from({ length: totalP }, (_, index) => ({
      type: 'page',
      page: index + 1,
      key: `p-${index + 1}`,
    }));
  }

  const pages = new Set([1, totalP, current - 1, current, current + 1]);
  const sorted = [...pages]
    .filter((p) => p >= 1 && p <= totalP)
    .sort((a, b) => a - b);

  const items = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) {
      items.push({ type: 'ellipsis', key: `e-${prev}-${p}` });
    }
    items.push({ type: 'page', page: p, key: `p-${p}` });
    prev = p;
  }
  return items;
});

const hasActiveFilters = computed(
  () =>
    showFavoritesOnly.value ||
    sortBy.value !== 'relevance' ||
    currentPage.value > 1 ||
    Boolean(searchQuery.value.trim()) ||
    selectedCategory.value !== DEFAULT_CATEGORY
);

const selectedGallery = computed(() => {
  if (!selectedItem.value) return [];
  const imgs = Array.isArray(selectedItem.value.images) ? selectedItem.value.images : [];
  if (imgs.length > 0) return imgs.slice(0, 4);
  return selectedItem.value.thumbnail ? [selectedItem.value.thumbnail] : [];
});

const selectedReviews = computed(() => {
  if (!Array.isArray(selectedItem.value?.reviews)) return [];
  return selectedItem.value.reviews.slice(0, 2);
});

function cycleSpotlight(step) {
  const len = spotlightPool.value.length;
  if (len <= 1) return;
  spotlightIndex.value = (spotlightIndex.value + step + len) % len;
}

function scrollToCatalog() {
  document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
}

function handleSearchSubmit() {
  showFavoritesOnly.value = false;
  searchNow();
}

function handleSearchInput() {
  showFavoritesOnly.value = false;
  scheduleSearch();
}

function handleCategoryClick(slug) {
  showFavoritesOnly.value = false;
  selectCategory(slug);
}

function handlePageChange(page) {
  if (showFavoritesOnly.value) {
    favoritesPage.value = Math.min(Math.max(1, page), displayedTotalPages.value);
    scrollToCatalog();
    return;
  }
  goToPage(page);
  scrollToCatalog();
}

function handleReset() {
  showFavoritesOnly.value = false;
  favoritesPage.value = 1;
  sortBy.value = 'relevance';
  resetFilters();
}

function toggleFavoritesView() {
  showFavoritesOnly.value = !showFavoritesOnly.value;
  favoritesPage.value = 1;
  if (showFavoritesOnly.value) {
    scrollToCatalog();
  }
}

function toggleFavorite(itemId) {
  const exists = favoriteIds.value.includes(itemId);
  favoriteIds.value = exists
    ? favoriteIds.value.filter((id) => id !== itemId)
    : [...favoriteIds.value, itemId];

  const nextCache = { ...favoriteItemsCache.value };
  if (exists) {
    delete nextCache[itemId];
  } else {
    const found =
      data.value.find((item) => item.id === itemId) ||
      spotlightPool.value.find((item) => item.id === itemId) ||
      (selectedItem.value?.id === itemId ? selectedItem.value : null);
    if (found) {
      nextCache[itemId] = found;
    }
  }
  favoriteItemsCache.value = nextCache;

  try {
    localStorage.setItem(FAVORITES_IDS_KEY, JSON.stringify(favoriteIds.value));
    localStorage.setItem(FAVORITES_CACHE_KEY, JSON.stringify(nextCache));
  } catch {
    // Mantiene estado en memoria si el almacenamiento local no está disponible.
  }
}

async function openDetail(item) {
  selectedItem.value = item;
  const gallery = Array.isArray(item.images) && item.images.length ? item.images : [];
  activeDialogImage.value = gallery[0] || item.thumbnail || '';
  await nextTick();
  if (detailDialog.value && !detailDialog.value.open) {
    detailDialog.value.showModal();
  }
}

function closeDetail() {
  if (detailDialog.value?.open) {
    detailDialog.value.close();
  }
}

function handleBackdropClick(event) {
  if (event.target === detailDialog.value) {
    closeDetail();
  }
}

onMounted(() => {
  fetchItems();
});
</script>

<template>
  <header class="top-bar">
    <a href="#top" class="brand-mark">CATÁLOGO</a>
    <output
      v-if="!isOnline"
      class="offline-notice"
      role="status"
      aria-live="polite"
    >
      Sin conexión
    </output>
    <button
      type="button"
      class="saved-toggle"
      :aria-pressed="showFavoritesOnly"
      @click="toggleFavoritesView"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        :fill="showFavoritesOnly ? 'currentColor' : 'none'"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      </svg>
      Guardados ({{ favoriteIds.length }})
    </button>
  </header>

  <section id="top" class="hero-banner" aria-labelledby="hero-title">
    <p class="hero-eyebrow">COLECCIÓN 2026 · SELECCIÓN TECNOLÓGICA</p>
    <h1 id="hero-title">Hardware esencial.<br />Diseño sin ruido.</h1>
    <p class="hero-lead">
      Dispositivos móviles, portátiles y accesorios con especificaciones
      claras, comparación de precios y disponibilidad inmediata.
    </p>

    <menu class="hero-actions">
      <li>
        <button
          type="button"
          class="hero-cta-primary"
          @click="
            handleCategoryClick('smartphones');
            scrollToCatalog();
          "
        >
          Explorar catálogo
        </button>
      </li>
      <li>
        <button
          type="button"
          class="hero-cta-secondary"
          @click="
            handleCategoryClick('laptops');
            scrollToCatalog();
          "
        >
          Ver laptops
        </button>
      </li>
    </menu>

    <ul class="hero-highlights" aria-label="Resumen de la colección">
      <li><strong>190+</strong><span>Artículos indexados</span></li>
      <li><strong>4</strong><span>Líneas tecnológicas</span></li>
      <li><strong>USD</strong><span>Precios actualizados</span></li>
    </ul>

    <article
      v-if="activeSpotlight"
      class="hero-spotlight"
      aria-label="Vitrina destacada"
    >
      <header class="spotlight-head">
        <span class="spotlight-tag">
          DESTACADO · 0{{ spotlightIndex + 1 }} / 0{{ spotlightPool.length }}
        </span>
        <menu
          v-if="spotlightPool.length > 1"
          class="spotlight-nav"
          aria-label="Cambiar producto destacado"
        >
          <li>
            <button
              type="button"
              class="spotlight-arrow"
              aria-label="Producto destacado anterior"
              @click="cycleSpotlight(-1)"
            >
              ‹
            </button>
          </li>
          <li>
            <button
              type="button"
              class="spotlight-arrow"
              aria-label="Siguiente producto destacado"
              @click="cycleSpotlight(1)"
            >
              ›
            </button>
          </li>
        </menu>
      </header>

      <img
        v-if="activeSpotlight.thumbnail"
        :src="activeSpotlight.thumbnail"
        :alt="`Imagen destacada de ${activeSpotlight.title}`"
        width="300"
        height="220"
      />

      <span class="spotlight-brand">
        {{ activeSpotlight.brand || activeSpotlight.category }}
        <template v-if="spotlightDiscount >= 2">
          · -{{ spotlightDiscount }}%
        </template>
      </span>
      <h2 class="spotlight-title">{{ activeSpotlight.title }}</h2>
      <p class="spotlight-price">
        ${{ Number(activeSpotlight.price ?? 0).toFixed(2) }}
        <span>★ {{ Number(activeSpotlight.rating ?? 0).toFixed(1) }}</span>
      </p>

      <footer class="spotlight-foot">
        <button
          type="button"
          class="spotlight-btn"
          @click="openDetail(activeSpotlight)"
        >
          Ver ficha →
        </button>
        <button
          type="button"
          class="spotlight-save"
          :aria-pressed="favoriteIds.includes(activeSpotlight.id)"
          :aria-label="
            favoriteIds.includes(activeSpotlight.id)
              ? 'Quitar de guardados'
              : 'Guardar producto destacado'
          "
          @click="toggleFavorite(activeSpotlight.id)"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            :fill="favoriteIds.includes(activeSpotlight.id) ? 'currentColor' : 'none'"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      </footer>
    </article>

    <article
      v-else
      class="hero-spotlight hero-spotlight-skeleton"
      aria-hidden="true"
    >
      <span class="sk-dark-media"></span>
      <span class="sk-dark-line"></span>
      <span class="sk-dark-line short"></span>
    </article>
  </section>

  <main id="catalogo" class="app-main">
    <form
      class="search-toolbar"
      role="search"
      aria-label="Buscar productos"
      @submit.prevent="handleSearchSubmit"
    >
      <label class="visually-hidden" for="catalog-search">
        Buscar producto
      </label>
      <input
        id="catalog-search"
        v-model="searchQuery"
        type="search"
        name="q"
        placeholder="Buscar por modelo, marca o categoría..."
        autocomplete="off"
        @input="handleSearchInput"
      />
      <button type="submit" class="search-submit">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        Buscar
      </button>
      <button
        type="button"
        class="btn-secondary"
        :disabled="!hasActiveFilters && !loading"
        @click="handleReset"
      >
        Limpiar
      </button>
    </form>

    <nav class="category-nav" aria-label="Categorías">
      <ul class="category-list">
        <li v-for="category in categories" :key="category.slug">
          <button
            type="button"
            class="category-pill"
            :aria-pressed="
              !showFavoritesOnly &&
              selectedCategory === category.slug &&
              !searchQuery.trim()
            "
            @click="handleCategoryClick(category.slug)"
          >
            {{ category.label }}
          </button>
        </li>
      </ul>
    </nav>

    <section class="results-bar" aria-label="Resumen y controles de vista">
      <StatusFeedback
        :status="displayedStatus"
        :error="error"
        :query="displayedQueryLabel"
        :count="displayedItems.length"
        :total="displayedTotal"
        :page="displayedPage"
        :page-size="pageSize"
        @retry="fetchItems"
      />

      <menu v-if="displayedStatus === 'success'" class="view-controls">
        <li>
          <label class="sort-control">
            <span>Orden</span>
            <select v-model="sortBy" aria-label="Ordenar productos">
              <option value="relevance">Relevancia</option>
              <option value="price-asc">Menor precio</option>
              <option value="price-desc">Mayor precio</option>
              <option value="rating-desc">Mejor valorados</option>
            </select>
          </label>
        </li>
        <li>
          <button
            type="button"
            class="view-btn"
            :aria-pressed="viewMode === 'grid'"
            aria-label="Vista en cuadrícula"
            @click="viewMode = 'grid'"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
            </svg>
          </button>
        </li>
        <li>
          <button
            type="button"
            class="view-btn"
            :aria-pressed="viewMode === 'list'"
            aria-label="Vista en lista"
            @click="viewMode = 'list'"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6" />
              <line x1="8" y1="12" x2="21" y2="12" />
              <line x1="8" y1="18" x2="21" y2="18" />
              <circle cx="4" cy="6" r="1" />
              <circle cx="4" cy="12" r="1" />
              <circle cx="4" cy="18" r="1" />
            </svg>
          </button>
        </li>
      </menu>
    </section>

    <section
      v-if="displayedStatus === 'loading'"
      class="catalog-grid"
      aria-hidden="true"
    >
      <article v-for="n in 8" :key="`sk-${n}`" class="skeleton-card">
        <span class="sk-media"></span>
        <span class="sk-line sk-title"></span>
        <span class="sk-line sk-text"></span>
        <span class="sk-line sk-price"></span>
      </article>
    </section>

    <section
      v-else-if="displayedStatus === 'success'"
      class="catalog-grid"
      :class="{ 'is-list': viewMode === 'list' }"
      aria-label="Productos"
    >
      <ItemCard
        v-for="item in displayedItems"
        :key="item.id"
        :item="item"
        :is-favorite="favoriteIds.includes(item.id)"
        @toggle-favorite="toggleFavorite"
        @inspect="openDetail"
      />
    </section>

    <nav
      v-if="displayedStatus === 'success' && displayedTotalPages > 1"
      class="pagination-nav"
      aria-label="Paginación de productos"
    >
      <ul class="pagination-list">
        <li>
          <button
            type="button"
            class="page-btn page-step"
            :disabled="displayedPage <= 1 || loading"
            @click="handlePageChange(displayedPage - 1)"
          >
            ← Anterior
          </button>
        </li>
        <li v-for="entry in paginationItems" :key="entry.key">
          <span
            v-if="entry.type === 'ellipsis'"
            class="page-ellipsis"
            aria-hidden="true"
          >
            …
          </span>
          <button
            v-else
            type="button"
            class="page-btn"
            :aria-current="entry.page === displayedPage ? 'page' : undefined"
            :disabled="loading && entry.page !== displayedPage"
            @click="handlePageChange(entry.page)"
          >
            {{ entry.page }}
          </button>
        </li>
        <li>
          <button
            type="button"
            class="page-btn page-step"
            :disabled="displayedPage >= displayedTotalPages || loading"
            @click="handlePageChange(displayedPage + 1)"
          >
            Siguiente →
          </button>
        </li>
      </ul>
    </nav>
  </main>

  <dialog
    ref="detailDialog"
    class="item-dialog"
    aria-labelledby="dialog-title"
    @click="handleBackdropClick"
    @close="selectedItem = null"
  >
    <article v-if="selectedItem" class="dialog-article">
      <header class="dialog-header">
        <span class="dialog-kicker">{{ selectedItem.brand || selectedItem.category }}</span>
        <h2 id="dialog-title">{{ selectedItem.title }}</h2>
        <button
          type="button"
          class="btn-secondary dialog-close"
          aria-label="Cerrar ficha"
          @click="closeDetail"
        >
          ✕
        </button>
      </header>

      <img
        v-if="activeDialogImage"
        class="dialog-hero-img"
        :src="activeDialogImage"
        :alt="`Imagen de ${selectedItem.title}`"
        width="440"
        height="300"
      />

      <menu v-if="selectedGallery.length > 1" class="dialog-thumbs" aria-label="Galería de imágenes">
        <li v-for="(imgUrl, idx) in selectedGallery" :key="imgUrl">
          <button
            type="button"
            class="thumb-btn"
            :aria-current="activeDialogImage === imgUrl ? 'true' : undefined"
            :aria-label="`Vista ${idx + 1} de ${selectedItem.title}`"
            @click="activeDialogImage = imgUrl"
          >
            <img :src="imgUrl" alt="" width="64" height="48" />
          </button>
        </li>
      </menu>

      <p class="dialog-description">{{ selectedItem.description }}</p>

      <ul class="dialog-meta" aria-label="Especificaciones técnicas">
        <li><strong>Precio</strong><span>${{ Number(selectedItem.price ?? 0).toFixed(2) }}</span></li>
        <li><strong>Valoración</strong><span>★ {{ Number(selectedItem.rating ?? 0).toFixed(1) }} / 5</span></li>
        <li><strong>Stock</strong><span>{{ selectedItem.stock ?? 0 }} unidades</span></li>
        <li v-if="selectedItem.sku"><strong>SKU</strong><span>{{ selectedItem.sku }}</span></li>
        <li v-if="selectedItem.warrantyInformation">
          <strong>Garantía</strong><span>{{ selectedItem.warrantyInformation }}</span>
        </li>
      </ul>

      <section v-if="selectedReviews.length" class="dialog-reviews" aria-label="Reseñas recientes">
        <h3>Opiniones verificadas</h3>
        <ul>
          <li v-for="(rev, i) in selectedReviews" :key="i">
            <strong>{{ rev.reviewerName }} · ★ {{ rev.rating }}</strong>
            <p>{{ rev.comment }}</p>
          </li>
        </ul>
      </section>

      <footer class="dialog-footer">
        <button
          type="button"
          :class="favoriteIds.includes(selectedItem.id) ? 'btn-saved' : 'btn-primary'"
          @click="toggleFavorite(selectedItem.id)"
        >
          {{
            favoriteIds.includes(selectedItem.id)
              ? 'Quitar de guardados'
              : 'Guardar producto'
          }}
        </button>
      </footer>
    </article>
  </dialog>

  <footer class="app-footer">
    <p>Catálogo · Precios expresados en USD</p>
    <a href="#top" class="back-to-top">Volver arriba ↑</a>
  </footer>
</template>
