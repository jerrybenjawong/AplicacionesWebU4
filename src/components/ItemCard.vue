<script setup>
import { computed } from 'vue';

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  isFavorite: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['toggle-favorite', 'inspect']);

const discountPercent = computed(() =>
  Math.round(Number(props.item.discountPercentage ?? 0))
);

const currentPrice = computed(() => Number(props.item.price ?? 0));

const originalPrice = computed(() => {
  if (discountPercent.value < 2 || currentPrice.value <= 0) {
    return null;
  }
  return currentPrice.value / (1 - discountPercent.value / 100);
});

const stockState = computed(() => {
  const stock = Number(props.item.stock ?? 0);
  if (stock <= 0) return 'out';
  if (stock <= 5) return 'low';
  return 'ok';
});

const stockLabel = computed(() => {
  const stock = Number(props.item.stock ?? 0);
  if (stock <= 0) return 'Agotado';
  if (stock <= 5) return `Últimas ${stock}`;
  return 'Disponible';
});
</script>

<template>
  <article class="item-card">
    <span class="item-brand">{{ props.item.brand || props.item.category }}</span>
    <span v-if="discountPercent >= 2" class="item-discount">
      -{{ discountPercent }}%
    </span>
    <img
      v-if="props.item.thumbnail"
      :src="props.item.thumbnail"
      :alt="`Fotografía de ${props.item.title}`"
      loading="lazy"
      decoding="async"
      width="320"
      height="240"
    />
    <h2 class="item-title">{{ props.item.title }}</h2>
    <p class="item-description">{{ props.item.description }}</p>
    <ul class="item-meta" aria-label="Datos del producto">
      <li class="item-pricing">
        <strong class="item-price">${{ currentPrice.toFixed(2) }}</strong>
        <s v-if="originalPrice" class="item-old-price">
          ${{ originalPrice.toFixed(2) }}
        </s>
      </li>
      <li class="item-stats">
        <span class="item-rating">★ {{ Number(props.item.rating ?? 0).toFixed(1) }}</span>
        <span class="item-stock" :data-state="stockState">
          {{ stockLabel }}
        </span>
      </li>
    </ul>
    <footer class="item-actions">
      <button
        type="button"
        class="btn-secondary"
        @click="emit('inspect', props.item)"
      >
        Ver ficha
      </button>
      <button
        type="button"
        :class="props.isFavorite ? 'btn-saved' : 'btn-primary'"
        :aria-pressed="props.isFavorite"
        @click="emit('toggle-favorite', props.item.id)"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          :fill="props.isFavorite ? 'currentColor' : 'none'"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
        {{ props.isFavorite ? 'Guardado' : 'Guardar' }}
      </button>
    </footer>
  </article>
</template>
