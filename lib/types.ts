export type Plan = 'basic' | 'pro' | 'premium'
export type Role = 'owner' | 'manager' | 'cashier' | 'worker'
export type OrderStatus = 'pending' | 'completed' | 'cancelled' | 'refunded'
export type QueueStatus = 'waiting' | 'in_progress' | 'done' | 'cancelled'

export interface Tenant {
  id: string
  name: string
  slug: string
  plan: Plan
  status: string
  phone?: string
  address?: string
  tax_rate: number
  created_at: string
}

export interface Branch {
  id: string
  tenant_id: string
  name: string
  city?: string
  phone?: string
  active: boolean
}

export interface User {
  id: string
  tenant_id: string
  branch_id?: string
  name: string
  username: string
  role: Role
  active: boolean
}

export interface Customer {
  id: string
  tenant_id: string
  name: string
  phone?: string
  loyalty_points: number
  notes?: string
  created_at: string
}

export interface Vehicle {
  id: string
  customer_id: string
  plate: string
  type: string
  color?: string
}

export interface Service {
  id: string
  tenant_id: string
  name: string
  price: number
  category?: string
  icon: string
  color: string
  active: boolean
}

export interface Order {
  id: string
  tenant_id: string
  branch_id?: string
  customer_id?: string
  cashier_id?: string
  vehicle_id?: string
  subtotal: number
  tax: number
  total: number
  payment_method: 'cash' | 'card' | 'transfer'
  status: OrderStatus
  notes?: string
  created_at: string
  customers?: Customer
  vehicles?: Vehicle
  order_items?: OrderItem[]
}

export interface OrderItem {
  id: string
  order_id: string
  service_id?: string
  service_name: string
  price: number
  qty: number
}

export interface Worker {
  id: string
  tenant_id: string
  branch_id?: string
  name: string
  busy: boolean
  jobs_done: number
  active: boolean
}

export interface QueueItem {
  id: string
  tenant_id: string
  order_id?: string
  worker_id?: string
  vehicle_plate?: string
  priority: number
  status: QueueStatus
  created_at: string
  workers?: Worker
  orders?: Order
}

export interface Expense {
  id: string
  tenant_id: string
  branch_id?: string
  title: string
  amount: number
  category?: string
  notes?: string
  date: string
}