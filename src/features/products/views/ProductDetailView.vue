<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { AppError } from '@/types/api'
import EmptyState from '@/components/ui/EmptyState.vue'
import ErrorBanner from '@/components/ui/ErrorBanner.vue'
import LoadingSpinner from '@/components/ui/LoadingSpinner.vue'
import { useProduct } from '../composables/useProducts'

const route = useRoute()
const id = computed(() => {
  const raw = route.params.id
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : null
})
const { data, error, isPending, isError, refetch } = useProduct(id)
const notFound = computed(() => id.value === null || (error.value instanceof AppError && error.value.kind === 'NOT_FOUND'))
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
</script>

<template>
  <div class="pa-6">
    <v-btn :to="{ name: 'products' }" variant="text" prepend-icon="mdi-arrow-left" class="mb-4">Products</v-btn>
    <EmptyState v-if="notFound" title="Product not found" description="This product no longer exists." />
    <LoadingSpinner v-else-if="isPending" label="Loading product" />
    <ErrorBanner v-else-if="isError" message="Unable to load the product." @retry="refetch()" />
    <template v-else-if="data">
      <v-card rounded="lg" class="mb-6">
        <v-card-title class="pa-6 pb-2">{{ data.product_name }}</v-card-title>
        <v-card-text>
          <div class="mb-2"><v-chip size="small" color="primary">{{ data.category_name }}</v-chip></div>
          <div class="text-h6">{{ money.format(data.unit_price) }}</div>
          <p class="my-3">{{ data.description }}</p>
          <v-chip size="small" :color="data.active ? 'success' : undefined">{{ data.active ? 'Active' : 'Inactive' }}</v-chip>
        </v-card-text>
      </v-card>
      <h2 class="text-h6 mb-4">Images</h2>
      <EmptyState v-if="data.images.length === 0" title="No images found" description="This product has no images." />
      <v-row v-else>
        <v-col v-for="image in data.images" :key="image.id" cols="12" sm="6" md="4">
          <v-card rounded="lg"><v-img :src="image.image_url" :alt="image.alt_text" height="220" cover /><v-card-text>{{ image.alt_text }}</v-card-text></v-card>
        </v-col>
      </v-row>
    </template>
  </div>
</template>
