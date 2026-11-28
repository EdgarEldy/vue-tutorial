import { useMutation, useQueryClient, type UseMutationReturnType } from '@tanstack/vue-query'
import { useAuthStore } from '@/stores/auth'
import * as service from '../service'
import * as cartService from '../cart.service'
import type { CartItemRequest, CartItemUpdateRequest, CartResponse, OrderRequest, OrderResponse, OrderStatusUpdateRequest } from '../types'

type SessionMutation<Result, Variables> = UseMutationReturnType<Result, Error, Variables, string | null>

/** Identifies the order and replacement fields. */
export interface OrderUpdateVariables {
  id: number
  request: OrderRequest
  sessionId: string
}

/** Identifies the order and requested status. */
export interface OrderStatusVariables {
  id: number
  request: OrderStatusUpdateRequest
  sessionId: string
}

/** Identifies a cart line and its new quantity. */
export interface CartUpdateVariables {
  id: number
  request: CartItemUpdateRequest
  sessionId: string
}

/**
 * Prevents an operation queued under one session from using replacement credentials.
 * @param expected - Session identifier captured synchronously by the user action.
 * @returns Nothing; throws before dispatch when the session changed.
 */
function requireSession(expected: string): void {
  const auth = useAuthStore()
  if (!auth.isAuthenticated || auth.claims?.jti !== expected) throw new Error('Session changed before request')
}

/**
 * Invalidates only data belonging to the session that started an operation.
 * @returns A callback that refreshes affected order, cart and customer data.
 */
function useRefresh(): (session: string | null, cart: boolean) => Promise<void> {
  const auth = useAuthStore()
  const client = useQueryClient()
  return async (session: string | null, cart: boolean): Promise<void> => {
    if (!session || auth.claims?.jti !== session || !auth.isAuthenticated) return
    await Promise.all([
      client.invalidateQueries({ queryKey: ['orders', session] }),
      client.invalidateQueries({ queryKey: ['customers', session] }),
      ...(cart ? [client.invalidateQueries({ queryKey: ['cart', session] })] : []),
    ])
  }
}

/**
 * Checks out the current cart and refreshes related server data.
 * @returns The checkout mutation and its pending state.
 */
export function useCheckout(): SessionMutation<OrderResponse, string> {
  const auth = useAuthStore()
  const refresh = useRefresh()
  return useMutation<OrderResponse, Error, string, string | null>({
    mutationKey: ['orders'],
    mutationFn: (sessionId: string) => {
      requireSession(sessionId)
      return service.checkout()
    },
    onMutate: () => auth.claims?.jti ?? null,
    onSuccess: (_order, _variables, session) => refresh(session ?? null, true),
  })
}

/**
 * Replaces an order without going through the cart.
 * @returns A mutation accepting the order identifier and replacement fields.
 */
export function useUpdateOrder(): SessionMutation<OrderResponse, OrderUpdateVariables> {
  const auth = useAuthStore()
  const refresh = useRefresh()
  return useMutation<OrderResponse, Error, OrderUpdateVariables, string | null>({
    mutationKey: ['orders'],
    mutationFn: ({ id, request, sessionId }: OrderUpdateVariables) => {
      requireSession(sessionId)
      return service.updateOrder(id, request)
    },
    onMutate: () => auth.claims?.jti ?? null,
    onSuccess: (_order, _variables, session) => refresh(session ?? null, false),
  })
}

/**
 * Changes an order's status and invalidates affected order views.
 * @returns A mutation accepting an identifier and status request.
 */
export function useUpdateOrderStatus(): SessionMutation<OrderResponse, OrderStatusVariables> {
  const auth = useAuthStore()
  const refresh = useRefresh()
  return useMutation<OrderResponse, Error, OrderStatusVariables, string | null>({
    mutationKey: ['orders'],
    mutationFn: ({ id, request, sessionId }: OrderStatusVariables) => {
      requireSession(sessionId)
      return service.updateStatus(id, request)
    },
    onMutate: () => auth.claims?.jti ?? null,
    onSuccess: (_order, _variables, session) => refresh(session ?? null, false),
  })
}

/**
 * Deletes an order and refreshes both order and customer histories.
 * @returns A mutation accepting an order identifier.
 */
export function useDeleteOrder(): SessionMutation<void, { id: number; sessionId: string }> {
  const auth = useAuthStore()
  const refresh = useRefresh()
  return useMutation<void, Error, { id: number; sessionId: string }, string | null>({
    mutationKey: ['orders'],
    mutationFn: ({ id, sessionId }: { id: number; sessionId: string }) => {
      requireSession(sessionId)
      return service.deleteOrder(id)
    },
    onMutate: () => auth.claims?.jti ?? null,
    onSuccess: (_order, _variables, session) => refresh(session ?? null, false),
  })
}

/**
 * Provides cart mutations without overwriting a replacement session's cache.
 * @returns Add, update, remove and clear mutations.
 */
export function useCartMutations(): {
  add: SessionMutation<CartResponse, { request: CartItemRequest; sessionId: string }>
  update: SessionMutation<CartResponse, CartUpdateVariables>
  remove: SessionMutation<CartResponse, { id: number; sessionId: string }>
  clear: SessionMutation<CartResponse, string>
} {
  const auth = useAuthStore()
  const client = useQueryClient()
  /** Refreshes the cart only if the originating session is still active.
   * @param session - Session identifier captured when the mutation started.
   * @returns A promise that settles after invalidation.
   */
  async function refresh(session: string | null): Promise<void> {
    if (session && auth.isAuthenticated && auth.claims?.jti === session) {
      await client.invalidateQueries({ queryKey: ['cart', session] })
    }
  }
  const options = {
    mutationKey: ['cart'],
    onMutate: () => auth.claims?.jti ?? null,
  }
  const add = useMutation({
    ...options,
    mutationFn: ({ request, sessionId }: { request: CartItemRequest; sessionId: string }) => {
      requireSession(sessionId)
      return cartService.addItem(request)
    },
    onSuccess: (_cart, _request, session) => refresh(session ?? null),
  })
  const update = useMutation({
    ...options,
    mutationFn: ({ id, request, sessionId }: CartUpdateVariables) => {
      requireSession(sessionId)
      return cartService.updateItem(id, request)
    },
    onSuccess: (_cart, _request, session) => refresh(session ?? null),
  })
  const remove = useMutation({
    ...options,
    mutationFn: ({ id, sessionId }: { id: number; sessionId: string }) => {
      requireSession(sessionId)
      return cartService.removeItem(id)
    },
    onSuccess: (_cart, _id, session) => refresh(session ?? null),
  })
  const clear = useMutation({
    ...options,
    mutationFn: (sessionId: string) => {
      requireSession(sessionId)
      return cartService.clearCart()
    },
    onSuccess: (_cart, _variables, session) => refresh(session ?? null),
  })
  return { add, update, remove, clear }
}
