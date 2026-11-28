/** Category data accepted by the create and update endpoints. */
export interface CategoryRequest {
  category_name: string
}

/** Product image as returned within a category detail. */
export interface ProductImageResponse {
  id: number
  image_url: string
  alt_text: string
  is_primary: boolean
  display_order: number
}

/** Product data embedded in category details, matching the API's snake_case fields. */
export interface ProductResponse {
  id: number
  product_name: string
  unit_price: number
  description: string
  active: boolean
  category_id: number
  category_name: string
  images: ProductImageResponse[]
}

/** Category representation; products are populated only by the detail endpoint. */
export interface CategoryResponse {
  id: number
  category_name: string
  created_at: string
  updated_at: string
  products: ProductResponse[]
}

/** Contract-compliant, zero-based pagination parameters. */
export interface CategoryParams {
  page: number
  size: number
  sort?: string
}
