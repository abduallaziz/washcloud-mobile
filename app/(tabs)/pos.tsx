import { useState, useEffect, useRef } from 'react'
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet,
  TextInput, ActivityIndicator,
} from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

// ─── Types ───────────────────────────────────────────────
interface Item {
  id: string; name: string; price: number
  category?: string; icon?: string; color?: string; active: boolean
}
interface CartItem { item: Item; qty: number }
interface CustomerResult {
  customer_id: string; name: string; phone: string
  loyalty_points: number; plates: string[]
}
interface PosConfig {
  name:  'required' | 'optional' | 'hidden'
  phone: 'required' | 'optional' | 'hidden'
  plate: 'required' | 'optional' | 'hidden'
}
interface InvoiceData {
  orderNumber: string; date: string
  customerName: string; phone: string; plate: string
  items: { name: string; price: number; qty: number }[]
  subtotal: number; tax: number; discount: number; total: number
  payMethod: string; cashAmount: number; cardAmount: number
}

// ─── Constants ───────────────────────────────────────────
const API = 'https://sefay-api-production.up.railway.app'

const PAY_METHODS = [
  { id: 'cash',     label: 'نقد',        emoji: '💵', color: '#00e5a0' },
  { id: 'mada',     label: 'مدى',        emoji: '🏧', color: '#00b4d8' },
  { id: 'visa',     label: 'فيزا',       emoji: '💳', color: '#4a90d9' },
  { id: 'mixed',    label: 'مختلط',      emoji: '🔀', color: '#a78bfa' },
] as const

type PayMethod = 'cash' | 'mada' | 'visa' | 'mixed'
type Step = 'drawer' | 'items' | 'customer' | 'payment' | 'invoice'

const STEPS = [
  { id: 'items',    label: 'المنتجات', num: 1 },
  { id: 'customer', label: 'العميل',   num: 2 },
  { id: 'payment',  label: 'الدفع',    num: 3 },
]

// ─── Component ───────────────────────────────────────────
export default function PosScreen() {
  const [session,        setSession]        = useState<any>(null)
  const [token,          setToken]          = useState<string>('')
  const [items,          setItems]          = useState<Item[]>([])
  const [cart,           setCart]           = useState<CartItem[]>([])
  const [step,           setStep]           = useState<Step>('drawer')
  const [activeCategory, setActiveCategory] = useState('الكل')
  const [posConfig,      setPosConfig]      = useState<PosConfig>({ name: 'optional', phone: 'optional', plate: 'optional' })

  // Drawer
  const [drawerAmount, setDrawerAmount] = useState('')

  // Customer
  const [searchQuery,    setSearchQuery]    = useState('')
  const [searchResults,  setSearchResults]  = useState<CustomerResult[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerResult | null>(null)
  const [isNewCustomer,  setIsNewCustomer]  = useState(false)
  const [newName,        setNewName]        = useState('')
  const [newPhone,       setNewPhone]       = useState('')
  const [newPlate,       setNewPlate]       = useState('')
  const [searching,      setSearching]      = useState(false)
  const [formError,      setFormError]      = useState('')

  // Payment
  const [payMethod,   setPayMethod]   = useState<PayMethod>('cash')
  const [cashAmount,  setCashAmount]  = useState('')
  const [cardAmount,  setCardAmount]  = useState('')
  const [couponCode,  setCouponCode]  = useState('')
  const [discount,    setDiscount]    = useState(0)
  const [couponMsg,   setCouponMsg]   = useState('')
  const [loading,     setLoading]     = useState(false)
  const [toast,       setToast]       = useState('')

  // Invoice
  const [invoice, setInvoice] = useState<InvoiceData | null>(null)

  const searchTimer = useRef<any>(null)

  // ─── Init ─────────────────────────────────────────────
  useEffect(() => { init() }, [])

  async function init() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    const t = s.access_token || s.token || ''
    setToken(t)
    await Promise.all([loadItems(s.tenant_id), loadPosConfig(t)])
  }

  async function loadItems(tenant_id: string) {
    const { data } = await supabase
      .from('items').select('*')
      .eq('tenant_id', tenant_id).eq('active', true).order('category')
    setItems(data || [])
  }

  async function loadPosConfig(t: string) {
    try {
      const res = await fetch(`${API}/business/pos-config`, {
        headers: { Authorization: `Bearer ${t}` }
      })
      if (res.ok) setPosConfig(await res.json())
    } catch {}
  }

  // ─── Drawer ───────────────────────────────────────────
  function openDrawer() {
    if (!drawerAmount || isNaN(Number(drawerAmount))) {
      showToast('⚠️ أدخل مبلغ الصندوق'); return
    }
    setStep('items')
    showToast(`✅ تم فتح الصندوق بـ ${drawerAmount} ر.س`)
  }

  // ─── Cart ─────────────────────────────────────────────
  function addToCart(item: Item) {
    setCart(prev => {
      const ex = prev.find(i => i.item.id === item.id)
      if (ex) return prev.map(i => i.item.id === item.id ? { ...i, qty: i.qty + 1 } : i)
      return [...prev, { item, qty: 1 }]
    })
  }
  function removeFromCart(id: string) { setCart(prev => prev.filter(i => i.item.id !== id)) }
  function changeQty(id: string, delta: number) {
    setCart(prev => prev.map(i => i.item.id === id ? { ...i, qty: Math.max(1, i.qty + delta) } : i))
  }

  // ─── Totals ───────────────────────────────────────────
  const subtotal = cart.reduce((s, i) => s + i.item.price * i.qty, 0)
  const tax      = +((subtotal - discount) * 0.15).toFixed(2)
  const total    = +(subtotal - discount + tax).toFixed(2)

  // ─── Customer Search ──────────────────────────────────
  useEffect(() => {
    if (searchQuery.length < 2) {
      setSearchResults([]); setSelectedCustomer(null)
      setIsNewCustomer(false); setFormError(''); return
    }
    clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => doSearch(searchQuery), 500)
    return () => clearTimeout(searchTimer.current)
  }, [searchQuery])

  async function doSearch(q: string) {
    setSearching(true)
    setSelectedCustomer(null); setIsNewCustomer(false); setSearchResults([])
    try {
      const res = await fetch(`${API}/customers/search?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const data = await res.json()
      if (data.length > 0) {
        setSearchResults(data)
      } else if (q.length >= 3) {
        setIsNewCustomer(true)
        // prefill حسب نوع البحث
        if (q.match(/^\d+$/)) setNewPhone(q)
        else setNewPlate(q.toUpperCase())
      }
    } catch {}
    setSearching(false)
  }

  function selectCustomer(c: CustomerResult) {
    setSelectedCustomer(c)
    setSearchResults([])
    setIsNewCustomer(false)
    showToast(`✅ ${c.name || c.phone}`)
  }

  // ─── Validation ───────────────────────────────────────
  function canProceed(): boolean {
    setFormError('')
    if (selectedCustomer) return true
    if (isNewCustomer) {
      if (posConfig.phone === 'required' && (!newPhone || newPhone.length < 10)) {
        setFormError('⚠️ رقم الجوال إجباري'); return false
      }
      if (posConfig.plate === 'required' && (!newPlate || newPlate.length < 3)) {
        setFormError('⚠️ رقم اللوحة إجباري'); return false
      }
      return true
    }
    // يقدر يكمل بدون عميل لو كل الحقول optional
    if (posConfig.phone !== 'required' && posConfig.plate !== 'required') return true
    setFormError('⚠️ يرجى البحث عن عميل أو إدخال بيانات جديدة')
    return false
  }

  // ─── Coupon ───────────────────────────────────────────
  async function validateCoupon() {
    if (!couponCode) return
    try {
      const res = await fetch(`${API}/coupons/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: couponCode, subtotal }),
      })
      const data = await res.json()
      if (data.discount) {
        setDiscount(data.discount)
        setCouponMsg(`✅ خصم ${data.discount} ر.س`)
      } else {
        setCouponMsg('❌ كوبون غير صالح')
      }
    } catch { setCouponMsg('❌ خطأ في التحقق') }
  }

  // ─── Checkout ─────────────────────────────────────────
  async function checkout() {
    if (cart.length === 0) { showToast('أضف منتجاً أولاً'); return }

    // Mixed payment validation
    if (payMethod === 'mixed') {
      const c = Number(cashAmount) || 0
      const k = Number(cardAmount) || 0
      if (Math.abs(c + k - total) > 0.01) {
        showToast(`⚠️ المبالغ لا تساوي الإجمالي ${total} ر.س`); return
      }
    }

    setLoading(true)
    try {
      // إنشاء أو إيجاد العميل
      let customer_id: string | null = selectedCustomer?.customer_id || null
      let vehicle_id:  string | null = null

      if (isNewCustomer && !customer_id) {
        const res = await fetch(`${API}/customers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ phone: newPhone || null, name: newName || null, plate: newPlate || null }),
        })
        const data = await res.json()
        customer_id = data.customer_id || null
        vehicle_id  = data.vehicle_id  || null
      }

      // إنشاء الطلب
      const orderBody: any = {
        customer_id,
        payment_method: payMethod,
        discount,
        coupon_code: couponCode || undefined,
        items: cart.map(i => ({
          item_id:   i.item.id,
          item_name: i.item.name,
          price:     i.item.price,
          qty:       i.qty,
        })),
      }

      if (payMethod === 'mixed') {
        orderBody.cash_amount = Number(cashAmount)
        orderBody.card_amount = Number(cardAmount)
      }

      const res = await fetch(`${API}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(orderBody),
      })
      const order = await res.json()

      if (!res.ok) { showToast('❌ ' + (order.message || 'خطأ في الطلب')); setLoading(false); return }

      const payLabel = PAY_METHODS.find(m => m.id === payMethod)?.label || payMethod
      setInvoice({
        orderNumber:  order.id?.slice(-8).toUpperCase() || '--------',
        date:         new Date().toLocaleString('ar-SA'),
        customerName: selectedCustomer?.name || newName || '',
        phone:        selectedCustomer?.phone || newPhone || '',
        plate:        selectedCustomer?.plates?.[0] || newPlate || '',
        items:        cart.map(i => ({ name: i.item.name, price: i.item.price, qty: i.qty })),
        subtotal, tax, discount, total, payMethod: payLabel,
        cashAmount: Number(cashAmount) || 0,
        cardAmount: Number(cardAmount) || 0,
      })

      // Reset
      setCart([]); setSearchQuery(''); setSelectedCustomer(null)
      setIsNewCustomer(false); setNewName(''); setNewPhone(''); setNewPlate('')
      setCouponCode(''); setDiscount(0); setCouponMsg('')
      setCashAmount(''); setCardAmount('')
      setStep('invoice'); setPayMethod('cash')
    } catch (e) { showToast('حدث خطأ، حاول مجدداً') }
    setLoading(false)
  }

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  function newOrder() {
    setInvoice(null); setStep('items')
  }

  const cats           = ['الكل', ...new Set(items.map(s => s.category || 'عام'))]
  const filteredItems  = activeCategory === 'الكل' ? items : items.filter(s => (s.category || 'عام') === activeCategory)
  const currentStepIdx = STEPS.findIndex(s => s.id === step)

  // ══════════════════════════════════════════════════════
  // ══ DRAWER ══
  // ══════════════════════════════════════════════════════
  if (step === 'drawer') return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}
      <View style={S.drawerWrap}>
        <View style={S.drawerIcon}><Text style={{ fontSize: 32 }}>🏦</Text></View>
        <Text style={S.drawerTitle}>فتح الصندوق</Text>
        <Text style={S.drawerSub}>يجب فتح الصندوق قبل البدء بالبيع</Text>
        <Text style={S.fieldLabel}>💰 رصيد الصندوق (ر.س)</Text>
        <TextInput
          style={S.drawerInput} placeholder="0" placeholderTextColor="#5a7a9a"
          keyboardType="numeric" value={drawerAmount} onChangeText={setDrawerAmount}
        />
        <TouchableOpacity style={S.drawerBtn} onPress={openDrawer}>
          <Text style={S.drawerBtnText}>🏦 فتح الصندوق</Text>
        </TouchableOpacity>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>← رجوع للداشبورد</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  // ══════════════════════════════════════════════════════
  // ══ INVOICE ══
  // ══════════════════════════════════════════════════════
  if (step === 'invoice' && invoice) return (
    <View style={S.screen}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 50 }}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <View style={S.invoiceCheck}><Text style={{ fontSize: 32 }}>✅</Text></View>
          <Text style={S.invoiceTitle}>تم إنشاء الطلب!</Text>
          <Text style={S.invoiceSub}>فاتورة رقم #{invoice.orderNumber}</Text>
        </View>

        <View style={S.card}>
          <View style={{ alignItems: 'center', marginBottom: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#1a2d4a', borderStyle: 'dashed' }}>
            <Text style={S.shopName}>{session?.tenant_name || 'Sefay'}</Text>
            <Text style={[S.shopSub, { color: '#8aaac8', fontWeight: '700', marginTop: 4 }]}>فاتورة ضريبية مبسطة</Text>
          </View>

          <View style={S.invoiceRow}>
            <Text style={S.invoiceRowLabel}>📅 {invoice.date}</Text>
            <Text style={S.invoiceRowLabel}>#️⃣ {invoice.orderNumber}</Text>
          </View>

          {(invoice.customerName || invoice.phone || invoice.plate) && (
            <View style={S.infoBox}>
              {invoice.customerName !== '' && <Text style={S.infoText}>👤 {invoice.customerName}</Text>}
              {invoice.phone !== ''        && <Text style={S.infoText}>📞 {invoice.phone}</Text>}
              {invoice.plate !== ''        && <Text style={S.infoText}>🚗 {invoice.plate}</Text>}
            </View>
          )}

          <Text style={S.sectionLabel}>المنتجات</Text>
          {invoice.items.map((item, i) => (
            <View key={i} style={S.invoiceItem}>
              <Text style={S.invoiceItemName}>{item.name} ×{item.qty}</Text>
              <Text style={S.invoiceItemPrice}>{(item.price * item.qty).toFixed(0)} ر.س</Text>
            </View>
          ))}

          <View style={S.totalBox}>
            <View style={S.totalRow}><Text style={S.totalLabel}>المجموع</Text><Text style={S.totalVal}>{invoice.subtotal.toFixed(0)} ر.س</Text></View>
            {invoice.discount > 0 && (
              <View style={S.totalRow}><Text style={[S.totalLabel, { color: '#00e5a0' }]}>خصم</Text><Text style={[S.totalVal, { color: '#00e5a0' }]}>- {invoice.discount.toFixed(0)} ر.س</Text></View>
            )}
            <View style={S.totalRow}><Text style={S.totalLabel}>VAT 15%</Text><Text style={S.totalVal}>{invoice.tax.toFixed(0)} ر.س</Text></View>
            <View style={[S.totalRow, { paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: '#1a2d4a' }]}>
              <Text style={[S.totalLabel, { color: '#00d4ff', fontWeight: '900', fontSize: 17 }]}>الإجمالي</Text>
              <Text style={[S.totalVal, { color: '#00d4ff', fontWeight: '900', fontSize: 17 }]}>{invoice.total.toFixed(0)} ر.س</Text>
            </View>
          </View>

          <View style={S.payBadge}>
            <Text style={S.payBadgeText}>
              {PAY_METHODS.find(m => m.label === invoice.payMethod)?.emoji || '💳'} {invoice.payMethod}
              {invoice.cashAmount > 0 && invoice.cardAmount > 0
                ? `  (نقد ${invoice.cashAmount.toFixed(0)} + بطاقة ${invoice.cardAmount.toFixed(0)})` : ''}
            </Text>
          </View>

          <View style={S.barcodeBox}>
            <Text style={S.barcodeText}>||| {invoice.orderNumber} |||</Text>
          </View>
        </View>

        <TouchableOpacity style={S.newOrderBtn} onPress={newOrder}>
          <Text style={S.newOrderBtnText}>+ طلب جديد</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  )

  // ══════════════════════════════════════════════════════
  // ══ MAIN STEPS ══
  // ══════════════════════════════════════════════════════
  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      {/* Header */}
      <View style={S.header}>
        <View style={S.headerTop}>
          <TouchableOpacity style={S.backCircle} onPress={() => router.replace('/(tabs)/dashboard')}>
            <Text style={{ color: '#8aaac8', fontSize: 18 }}>←</Text>
          </TouchableOpacity>
          <Text style={S.headerTitle}>🛒 كاشير POS</Text>
          {cart.length > 0 && (
            <View style={S.cartBadge}>
              <Text style={S.cartBadgeText}>{cart.length} · {total.toFixed(0)} ر.س</Text>
            </View>
          )}
        </View>

        {step !== 'items' && (
          <View style={S.stepsRow}>
            {STEPS.map((s, i) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View style={{ alignItems: 'center', flex: 1 }}>
                  <View style={[S.stepCircle, currentStepIdx === i && S.stepActive, currentStepIdx > i && S.stepDone]}>
                    <Text style={[S.stepNum, currentStepIdx === i && { color: '#000' }, currentStepIdx > i && { color: '#00d4ff' }]}>
                      {currentStepIdx > i ? '✓' : s.num}
                    </Text>
                  </View>
                  <Text style={[S.stepLabel, currentStepIdx === i && { color: '#00d4ff' }]}>{s.label}</Text>
                </View>
                {i < STEPS.length - 1 && (
                  <View style={[S.stepLine, currentStepIdx > i && { backgroundColor: 'rgba(0,212,255,0.4)' }]} />
                )}
              </View>
            ))}
          </View>
        )}

        {step === 'items' && cats.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            {cats.map(cat => (
              <TouchableOpacity key={cat} onPress={() => setActiveCategory(cat)}
                style={[S.catTab, activeCategory === cat && S.catTabActive]}>
                <Text style={[S.catTabText, activeCategory === cat && { color: '#00d4ff' }]}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      {/* ══ STEP 1: ITEMS ══ */}
      {step === 'items' && (
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 100 }}>
          <View style={S.servicesGrid}>
            {filteredItems.map(item => {
              const inCart = cart.find(i => i.item.id === item.id)
              const c = item.color || '#00d4ff'
              return (
                <TouchableOpacity key={item.id} onPress={() => addToCart(item)}
                  style={[S.serviceCard, inCart && { borderColor: c, backgroundColor: c + '15' }]}>
                  {inCart && (
                    <TouchableOpacity onPress={() => removeFromCart(item.id)} style={S.removeBtn}>
                      <Text style={S.removeBtnText}>✕</Text>
                    </TouchableOpacity>
                  )}
                  <View style={[S.serviceIcon, { backgroundColor: c + '15', borderColor: c + '25' }]}>
                    <Text style={{ fontSize: 22 }}>{item.icon || '📦'}</Text>
                  </View>
                  <Text style={[S.serviceName, { color: c }]}>{item.name}</Text>
                  <Text style={S.servicePrice}>{item.price}<Text style={{ fontSize: 10, color: '#5a7a9a' }}> ر.س</Text></Text>
                  {inCart && (
                    <View style={S.qtyRow}>
                      <TouchableOpacity onPress={() => changeQty(item.id, -1)} style={S.qtyBtn}>
                        <Text style={S.qtyBtnText}>-</Text>
                      </TouchableOpacity>
                      <Text style={[S.qtyVal, { color: c }]}>×{inCart.qty}</Text>
                      <TouchableOpacity onPress={() => changeQty(item.id, 1)} style={S.qtyBtn}>
                        <Text style={S.qtyBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              )
            })}
          </View>
          {filteredItems.length === 0 && (
            <View style={{ alignItems: 'center', padding: 60 }}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>📦</Text>
              <Text style={{ color: '#5a7a9a' }}>لا توجد منتجات في هذا القسم</Text>
            </View>
          )}
        </ScrollView>
      )}

      {step === 'items' && cart.length > 0 && (
        <TouchableOpacity style={S.floatBtn} onPress={() => setStep('customer')}>
          <Text style={S.floatBtnText}>التالي · {total.toFixed(0)} ر.س ←</Text>
        </TouchableOpacity>
      )}

      {/* ══ STEP 2: CUSTOMER ══ */}
      {step === 'customer' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {/* ملخص السلة */}
          <View style={S.card}>
            <Text style={S.sectionLabel}>📋 الطلب</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {cart.map(i => (
                <View key={i.item.id} style={[S.cartTag, { backgroundColor: (i.item.color || '#00d4ff') + '15', borderColor: (i.item.color || '#00d4ff') + '25' }]}>
                  <Text style={[S.cartTagText, { color: i.item.color || '#00d4ff' }]}>
                    {i.item.icon} {i.item.name} ×{i.qty}
                  </Text>
                </View>
              ))}
            </View>
            <View style={S.totalRow}>
              <Text style={[S.totalLabel, { fontSize: 14, fontWeight: '900', color: '#00d4ff' }]}>الإجمالي</Text>
              <Text style={[S.totalVal, { fontSize: 14, fontWeight: '900', color: '#00d4ff' }]}>{total.toFixed(0)} ر.س</Text>
            </View>
          </View>

          {/* بحث العميل */}
          <View style={[S.card, formError ? { borderColor: 'rgba(255,85,102,0.4)' } : {}]}>
            <Text style={S.sectionLabel}>🔍 بحث عن عميل</Text>
            <TextInput
              style={[S.searchInput, selectedCustomer ? { borderColor: 'rgba(0,229,160,0.5)' } : {}]}
              placeholder="ابحث بالجوال أو اللوحة أو الاسم"
              placeholderTextColor="#5a7a9a"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoFocus
            />
            {searching && <ActivityIndicator color="#00d4ff" style={{ marginTop: 8 }} />}

            {/* نتائج البحث */}
            {searchResults.map(c => (
              <TouchableOpacity key={c.customer_id} onPress={() => selectCustomer(c)} style={S.customerFound}>
                <View style={S.customerFoundIcon}><Text style={{ fontSize: 20 }}>👤</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={S.customerFoundTitle}>{c.name || 'بدون اسم'}</Text>
                  <Text style={S.customerFoundSub}>
                    {c.phone && `📞 ${c.phone}`}
                    {c.plates?.length > 0 && `  🚗 ${c.plates[0]}`}
                  </Text>
                </View>
                <Text style={{ color: '#f0c040', fontWeight: '700' }}>⭐ {c.loyalty_points}</Text>
              </TouchableOpacity>
            ))}

            {/* عميل محدد */}
            {selectedCustomer && (
              <View style={[S.customerFound, { borderColor: 'rgba(0,229,160,0.4)' }]}>
                <View style={S.customerFoundIcon}><Text style={{ fontSize: 20 }}>✅</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={S.customerFoundTitle}>{selectedCustomer.name || selectedCustomer.phone}</Text>
                  <Text style={S.customerFoundSub}>
                    {selectedCustomer.phone && `📞 ${selectedCustomer.phone}`}
                    {selectedCustomer.plates?.length > 0 && `  🚗 ${selectedCustomer.plates[0]}`}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => { setSelectedCustomer(null); setSearchQuery('') }}>
                  <Text style={{ color: '#ff5566', fontSize: 18 }}>✕</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* عميل جديد */}
          {isNewCustomer && !selectedCustomer && (
            <View style={[S.card, { borderColor: 'rgba(240,192,64,0.3)' }]}>
              <Text style={[S.sectionLabel, { color: '#f0c040' }]}>➕ عميل جديد</Text>

              {posConfig.name !== 'hidden' && (
                <>
                  <Text style={S.fieldLabel}>👤 الاسم {posConfig.name === 'required' && <Text style={{ color: '#ff5566' }}>*</Text>}</Text>
                  <TextInput style={S.input} placeholder="اسم العميل" placeholderTextColor="#5a7a9a"
                    value={newName} onChangeText={setNewName} />
                </>
              )}

              {posConfig.phone !== 'hidden' && (
                <>
                  <Text style={S.fieldLabel}>📞 الجوال {posConfig.phone === 'required' && <Text style={{ color: '#ff5566' }}>*</Text>}</Text>
                  <TextInput style={S.input} placeholder="05XXXXXXXX" placeholderTextColor="#5a7a9a"
                    value={newPhone} onChangeText={setNewPhone} keyboardType="phone-pad" />
                </>
              )}

              {posConfig.plate !== 'hidden' && (
                <>
                  <Text style={S.fieldLabel}>🚗 رقم اللوحة {posConfig.plate === 'required' && <Text style={{ color: '#ff5566' }}>*</Text>}</Text>
                  <TextInput style={S.input} placeholder="ABC1234" placeholderTextColor="#5a7a9a"
                    value={newPlate} onChangeText={v => setNewPlate(v.toUpperCase())}
                    autoCapitalize="characters" />
                </>
              )}
            </View>
          )}

          {formError !== '' && (
            <View style={S.errorBox}><Text style={S.errorText}>{formError}</Text></View>
          )}

          <View style={S.btnRow}>
            <TouchableOpacity style={S.backBtnRow} onPress={() => setStep('items')}>
              <Text style={S.backBtnText}>← رجوع</Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.nextBtn} onPress={() => { if (canProceed()) setStep('payment') }}>
              <Text style={S.nextBtnText}>التالي ←</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* ══ STEP 3: PAYMENT ══ */}
      {step === 'payment' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {/* ملخص */}
          <View style={S.card}>
            <Text style={S.sectionLabel}>📋 ملخص الطلب</Text>
            {cart.map(i => (
              <View key={i.item.id} style={S.orderItem}>
                <Text style={S.orderItemName}>{i.item.icon} {i.item.name} ×{i.qty}</Text>
                <Text style={S.orderItemPrice}>{(i.item.price * i.qty).toFixed(0)} ر.س</Text>
              </View>
            ))}
            <View style={S.totalRow}><Text style={S.totalLabel}>المجموع</Text><Text style={S.totalVal}>{subtotal.toFixed(0)} ر.س</Text></View>
            {discount > 0 && (
              <View style={S.totalRow}>
                <Text style={[S.totalLabel, { color: '#00e5a0' }]}>خصم</Text>
                <Text style={[S.totalVal, { color: '#00e5a0' }]}>- {discount.toFixed(0)} ر.س</Text>
              </View>
            )}
            <View style={S.totalRow}><Text style={S.totalLabel}>VAT 15%</Text><Text style={S.totalVal}>{tax.toFixed(0)} ر.س</Text></View>
            <View style={[S.totalRow, { paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: '#1a2d4a' }]}>
              <Text style={[S.totalLabel, { color: '#00d4ff', fontWeight: '900', fontSize: 18 }]}>الإجمالي</Text>
              <Text style={[S.totalVal, { color: '#00d4ff', fontWeight: '900', fontSize: 18 }]}>{total.toFixed(0)} ر.س</Text>
            </View>
          </View>

          {/* كوبون */}
          <View style={S.card}>
            <Text style={S.sectionLabel}>🎟️ كوبون خصم</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[S.input, { flex: 1, marginBottom: 0 }]}
                placeholder="أدخل كود الكوبون" placeholderTextColor="#5a7a9a"
                value={couponCode} onChangeText={v => { setCouponCode(v); setCouponMsg(''); setDiscount(0) }}
                autoCapitalize="characters"
              />
              <TouchableOpacity style={S.couponBtn} onPress={validateCoupon}>
                <Text style={S.couponBtnText}>تطبيق</Text>
              </TouchableOpacity>
            </View>
            {couponMsg !== '' && (
              <Text style={[S.couponMsg, { color: couponMsg.startsWith('✅') ? '#00e5a0' : '#ff5566' }]}>{couponMsg}</Text>
            )}
          </View>

          {/* طريقة الدفع */}
          <View style={S.card}>
            <Text style={S.sectionLabel}>💳 طريقة الدفع</Text>
            <View style={S.payGrid}>
              {PAY_METHODS.map(m => (
                <TouchableOpacity key={m.id} onPress={() => setPayMethod(m.id as PayMethod)}
                  style={[S.payCard, payMethod === m.id && { borderColor: m.color, backgroundColor: m.color + '15' }]}>
                  <View style={S.payCardIcon}><Text style={{ fontSize: 22 }}>{m.emoji}</Text></View>
                  <View>
                    <Text style={[S.payCardLabel, payMethod === m.id && { color: m.color }]}>{m.label}</Text>
                    {payMethod === m.id && <Text style={{ fontSize: 10, color: m.color }}>✓ محدد</Text>}
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            {/* مختلط */}
            {payMethod === 'mixed' && (
              <View style={{ marginTop: 12, gap: 8 }}>
                <Text style={S.fieldLabel}>💵 المبلغ نقد</Text>
                <TextInput style={S.input} placeholder="0" placeholderTextColor="#5a7a9a"
                  value={cashAmount} onChangeText={v => {
                    setCashAmount(v)
                    setCardAmount((total - (Number(v) || 0)).toFixed(2))
                  }}
                  keyboardType="numeric" />
                <Text style={S.fieldLabel}>💳 المبلغ بطاقة</Text>
                <TextInput style={S.input} placeholder="0" placeholderTextColor="#5a7a9a"
                  value={cardAmount} onChangeText={setCardAmount} keyboardType="numeric" />
                <Text style={{ fontSize: 11, color: Number(cashAmount) + Number(cardAmount) === total ? '#00e5a0' : '#ff5566', textAlign: 'center' }}>
                  {Number(cashAmount) + Number(cardAmount) === total
                    ? `✅ المجموع صح: ${total.toFixed(0)} ر.س`
                    : `⚠️ المجموع: ${(Number(cashAmount) + Number(cardAmount)).toFixed(0)} من ${total.toFixed(0)} ر.س`}
                </Text>
              </View>
            )}
          </View>

          <View style={S.btnRow}>
            <TouchableOpacity style={S.backBtnRow} onPress={() => setStep('customer')}>
              <Text style={S.backBtnText}>← رجوع</Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.confirmBtn} onPress={checkout} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={S.confirmBtnText}>✓ تأكيد {total.toFixed(0)} ر.س</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </View>
  )
}

// ─── Styles (نفس الستايل الأصلي) ─────────────────────────
const S = StyleSheet.create({
  screen:            { flex: 1, backgroundColor: '#060d1a' },
  header:            { backgroundColor: '#0b1528', padding: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  headerTop:         { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 10 },
  headerTitle:       { fontSize: 15, fontWeight: '900', color: '#00d4ff' },
  backCircle:        { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  cartBadge:         { marginLeft: 'auto', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)' },
  cartBadgeText:     { fontSize: 12, fontWeight: '800', color: '#00d4ff' },
  stepsRow:          { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  stepCircle:        { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 2, borderColor: '#1a2d4a', alignItems: 'center', justifyContent: 'center' },
  stepActive:        { backgroundColor: '#00d4ff', borderColor: '#00d4ff' },
  stepDone:          { backgroundColor: 'rgba(0,212,255,0.25)', borderColor: 'rgba(0,212,255,0.4)' },
  stepNum:           { fontSize: 11, fontWeight: '900', color: '#5a7a9a' },
  stepLabel:         { fontSize: 9, color: '#5a7a9a', marginTop: 2 },
  stepLine:          { height: 2, flex: 1, backgroundColor: '#1a2d4a', marginBottom: 12 },
  catTab:            { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  catTabActive:      { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' },
  catTabText:        { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  servicesGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  serviceCard:       { width: '47%', backgroundColor: '#0b1528', borderWidth: 1.5, borderColor: '#1a2d4a', borderRadius: 14, padding: 12, alignItems: 'center', gap: 6, position: 'relative' },
  serviceIcon:       { width: 46, height: 46, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  serviceName:       { fontSize: 12, fontWeight: '800', textAlign: 'center' },
  servicePrice:      { fontSize: 13, fontWeight: '900', color: '#ddeeff' },
  removeBtn:         { position: 'absolute', top: 6, left: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(255,85,102,0.2)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.4)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  removeBtnText:     { color: '#ff5566', fontSize: 11, fontWeight: '900' },
  qtyRow:            { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn:            { width: 22, height: 22, borderRadius: 6, backgroundColor: 'rgba(0,212,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  qtyBtnText:        { color: '#00d4ff', fontSize: 14 },
  qtyVal:            { fontSize: 12, fontWeight: '800' },
  floatBtn:          { position: 'absolute', bottom: 20, alignSelf: 'center', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 20, backgroundColor: '#00d4ff' },
  floatBtnText:      { color: '#fff', fontSize: 15, fontWeight: '900' },
  card:              { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1a2d4a' },
  sectionLabel:      { fontSize: 11, color: '#5a7a9a', fontWeight: '700', marginBottom: 10 },
  cartTag:           { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  cartTagText:       { fontSize: 11, fontWeight: '700' },
  searchInput:       { backgroundColor: '#111e33', borderWidth: 1.5, borderColor: '#1a2d4a', borderRadius: 12, padding: 13, color: '#ddeeff', fontSize: 15, fontWeight: '800', textAlign: 'right', marginBottom: 10 },
  customerFound:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: 'rgba(0,229,160,0.08)', borderWidth: 1, borderColor: 'rgba(0,229,160,0.25)', marginBottom: 8 },
  customerFoundIcon: { width: 40, height: 40, borderRadius: 11, backgroundColor: 'rgba(0,229,160,0.15)', alignItems: 'center', justifyContent: 'center' },
  customerFoundTitle:{ fontSize: 14, fontWeight: '800', color: '#00e5a0' },
  customerFoundSub:  { fontSize: 12, color: '#5a7a9a', marginTop: 2 },
  fieldLabel:        { fontSize: 11, color: '#5a7a9a', marginBottom: 5 },
  input:             { backgroundColor: '#111e33', borderWidth: 1.5, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 15, textAlign: 'right', marginBottom: 10 },
  errorBox:          { padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,85,102,0.08)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.2)', marginBottom: 12 },
  errorText:         { fontSize: 12, color: '#ff5566', fontWeight: '700' },
  infoBox:           { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 8, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.06)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.1)', marginBottom: 10 },
  infoText:          { fontSize: 12, color: '#8aaac8' },
  orderItem:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, marginBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(26,45,74,0.5)' },
  orderItemName:     { fontSize: 13, color: '#ddeeff' },
  orderItemPrice:    { fontSize: 13, fontWeight: '800', color: '#00d4ff' },
  totalBox:          { backgroundColor: 'rgba(0,212,255,0.04)', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(0,212,255,0.08)' },
  totalRow:          { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalLabel:        { fontSize: 12, color: '#5a7a9a' },
  totalVal:          { fontSize: 12, color: '#ddeeff', fontWeight: '700' },
  payGrid:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  payCard:           { width: '47%', padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1.5, borderColor: '#1a2d4a', flexDirection: 'row', alignItems: 'center', gap: 10 },
  payCardIcon:       { width: 40, height: 40, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center', justifyContent: 'center' },
  payCardLabel:      { fontSize: 13, fontWeight: '800', color: '#8aaac8' },
  couponBtn:         { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)', justifyContent: 'center' },
  couponBtnText:     { fontSize: 13, fontWeight: '700', color: '#00d4ff' },
  couponMsg:         { fontSize: 12, fontWeight: '700', marginTop: 8 },
  btnRow:            { flexDirection: 'row', gap: 10 },
  backBtnRow:        { flex: 1, padding: 13, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  backBtnText:       { fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  nextBtn:           { flex: 2, padding: 13, borderRadius: 14, backgroundColor: '#00d4ff', alignItems: 'center' },
  nextBtnText:       { fontSize: 15, fontWeight: '900', color: '#fff' },
  confirmBtn:        { flex: 2, padding: 13, borderRadius: 14, backgroundColor: '#00e5a0', alignItems: 'center' },
  confirmBtnText:    { fontSize: 15, fontWeight: '900', color: '#fff' },
  drawerWrap:        { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  drawerIcon:        { width: 70, height: 70, borderRadius: 20, backgroundColor: 'rgba(240,192,64,0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  drawerTitle:       { fontSize: 20, fontWeight: '900', color: '#f0c040', marginBottom: 6 },
  drawerSub:         { fontSize: 13, color: '#5a7a9a', marginBottom: 32, textAlign: 'center' },
  drawerInput:       { width: '100%', maxWidth: 320, backgroundColor: '#0b1528', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 14, padding: 16, color: '#f0c040', fontSize: 22, fontWeight: '900', textAlign: 'center', marginBottom: 14 },
  drawerBtn:         { width: '100%', maxWidth: 320, padding: 15, backgroundColor: '#f0c040', borderRadius: 14, alignItems: 'center', marginBottom: 10 },
  drawerBtnText:     { fontSize: 16, fontWeight: '900', color: '#000' },
  backBtn:           { width: '100%', maxWidth: 320, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  invoiceCheck:      { width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(0,229,160,0.15)', borderWidth: 2, borderColor: 'rgba(0,229,160,0.3)', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  invoiceTitle:      { fontSize: 18, fontWeight: '900', color: '#00e5a0' },
  invoiceSub:        { fontSize: 12, color: '#5a7a9a', marginTop: 4 },
  shopName:          { fontSize: 16, fontWeight: '900', color: '#00d4ff' },
  shopSub:           { fontSize: 11, color: '#5a7a9a' },
  invoiceRow:        { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  invoiceRowLabel:   { fontSize: 11, color: '#5a7a9a' },
  invoiceItem:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: 'rgba(26,45,74,0.5)' },
  invoiceItemName:   { fontSize: 13, color: '#ddeeff' },
  invoiceItemPrice:  { fontSize: 13, fontWeight: '700', color: '#00d4ff' },
  payBadge:          { backgroundColor: 'rgba(0,229,160,0.07)', borderRadius: 10, padding: 8, alignItems: 'center', marginBottom: 14, borderWidth: 1, borderColor: 'rgba(0,229,160,0.15)' },
  payBadgeText:      { fontSize: 13, fontWeight: '700', color: '#00e5a0' },
  barcodeBox:        { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 10, padding: 12, alignItems: 'center', borderWidth: 1, borderColor: '#1a2d4a' },
  barcodeText:       { fontFamily: 'monospace', fontSize: 18, letterSpacing: 3, color: '#ddeeff', marginBottom: 4 },
  newOrderBtn:       { padding: 14, borderRadius: 14, backgroundColor: '#00d4ff', alignItems: 'center', marginBottom: 10 },
  newOrderBtnText:   { fontSize: 14, fontWeight: '700', color: '#fff' },
  toast:             { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:         { fontSize: 13, fontWeight: '700', color: '#fff' },
})