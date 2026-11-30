import { ref, computed, onScopeDispose } from 'vue';
import { apiClient } from '../services/apiClient.js';

export const CATALOG_CATEGORIES = Object.freeze([
  { slug: 'smartphones', label: 'Smartphones' },
  { slug: 'laptops', label: 'Laptops' },
  { slug: 'tablets', label: 'Tablets' },
  { slug: 'mobile-accessories', label: 'Accesorios' },
  { slug: 'all', label: 'Todo el catálogo' },
]);

export const DEFAULT_CATEGORY = 'smartphones';
export const PAGE_SIZE = 12;

export function useItems() {
  const data = ref([]);
  const loading = ref(false);
  const error = ref(null);
  const total = ref(0);
  const currentPage = ref(1);
  const hasFetched = ref(false);

  const searchQuery = ref('');
  const selectedCategory = ref(DEFAULT_CATEGORY);

  let activeController = null;
  let debounceTimer = null;

  const totalPages = computed(() =>
    Math.max(1, Math.ceil(total.value / PAGE_SIZE))
  );

  const empty = computed(
    () => !loading.value && !error.value && hasFetched.value && data.value.length === 0
  );

  const status = computed(() => {
    if (loading.value) return 'loading';
    if (error.value) return 'error';
    if (empty.value) return 'empty';
    return 'success';
  });

  const activeQueryLabel = computed(() => {
    const trimmed = searchQuery.value.trim();
    if (trimmed) return trimmed;
    if (selectedCategory.value !== 'all') {
      const match = CATALOG_CATEGORIES.find((c) => c.slug === selectedCategory.value);
      return match ? match.label : selectedCategory.value;
    }
    return '';
  });

  function clearDebounce() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  async function fetchItems() {
    clearDebounce();

    if (activeController) {
      activeController.abort();
    }

    const controller = new AbortController();
    activeController = controller;

    loading.value = true;
    error.value = null;

    const query = searchQuery.value.trim();
    const category = selectedCategory.value;
    const skip = (currentPage.value - 1) * PAGE_SIZE;

    try {
      let endpoint = '/products';
      const params = { limit: PAGE_SIZE, skip };

      if (query) {
        endpoint = '/products/search';
        params.q = query;
      } else if (category && category !== 'all') {
        endpoint = `/products/category/${encodeURIComponent(category)}`;
      }

      const payload = await apiClient.get(endpoint, {
        params,
        signal: controller.signal,
      });

      if (controller !== activeController) {
        return;
      }

      const products = Array.isArray(payload?.products) ? payload.products : [];
      data.value = products;
      total.value = typeof payload?.total === 'number' ? payload.total : products.length;
      hasFetched.value = true;
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }

      if (controller === activeController) {
        error.value = err?.message || 'No se pudieron cargar los productos.';
        data.value = [];
        total.value = 0;
        hasFetched.value = true;
      }
    } finally {
      if (controller === activeController) {
        loading.value = false;
      }
    }
  }

  function scheduleSearch(delayMs = 280) {
    selectedCategory.value = 'all';
    currentPage.value = 1;
    clearDebounce();
    debounceTimer = setTimeout(() => {
      fetchItems();
    }, delayMs);
  }

  function searchNow() {
    selectedCategory.value = 'all';
    currentPage.value = 1;
    fetchItems();
  }

  function selectCategory(categorySlug) {
    searchQuery.value = '';
    selectedCategory.value = categorySlug;
    currentPage.value = 1;
    fetchItems();
  }

  function goToPage(page) {
    const safePage = Math.min(Math.max(1, page), totalPages.value);
    if (safePage === currentPage.value && hasFetched.value) {
      return;
    }
    currentPage.value = safePage;
    fetchItems();
  }

  function resetFilters() {
    searchQuery.value = '';
    selectedCategory.value = DEFAULT_CATEGORY;
    currentPage.value = 1;
    fetchItems();
  }

  onScopeDispose(() => {
    clearDebounce();
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  });

  return {
    data,
    loading,
    error,
    empty,
    status,
    total,
    currentPage,
    totalPages,
    pageSize: PAGE_SIZE,
    searchQuery,
    selectedCategory,
    activeQueryLabel,
    categories: CATALOG_CATEGORIES,
    fetchItems,
    scheduleSearch,
    searchNow,
    selectCategory,
    goToPage,
    resetFilters,
  };
}
