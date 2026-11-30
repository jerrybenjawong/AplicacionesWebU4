<script setup>
import { computed } from 'vue';

const props = defineProps({
  status: {
    type: String,
    required: true,
    validator: (value) => ['loading', 'success', 'empty', 'error'].includes(value),
  },
  error: {
    type: String,
    default: null,
  },
  query: {
    type: String,
    default: '',
  },
  count: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  page: {
    type: Number,
    default: 1,
  },
  pageSize: {
    type: Number,
    default: 12,
  },
});

const emit = defineEmits(['retry']);

const rangeLabel = computed(() => {
  if (props.count <= 0) {
    return `0 de ${props.total} productos`;
  }
  const start = (props.page - 1) * props.pageSize + 1;
  const end = start + props.count - 1;
  return `${start}–${end} de ${props.total} productos`;
});
</script>

<template>
  <output
    v-if="props.status === 'loading'"
    class="status-feedback status-loading"
    role="status"
    aria-live="polite"
  >
    Cargando productos...
  </output>

  <aside
    v-else-if="props.status === 'error'"
    class="status-feedback status-error"
    role="alert"
    aria-live="assertive"
  >
    <p>{{ props.error }}</p>
    <button type="button" @click="emit('retry')">Reintentar</button>
  </aside>

  <p
    v-else-if="props.status === 'empty'"
    class="status-feedback status-empty"
    role="status"
    aria-live="polite"
  >
    No hay productos disponibles{{ props.query ? ` en «${props.query}»` : '' }}.
  </p>

  <output
    v-else
    class="status-feedback status-success"
    role="status"
    aria-live="polite"
  >
    {{ rangeLabel }}{{ props.query ? ` · ${props.query}` : '' }}
  </output>
</template>
