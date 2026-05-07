import { useState, useEffect } from 'react'
import {
  View, Text, TouchableOpacity, ScrollView, StyleSheet,
  TextInput, ActivityIndicator, Modal
} from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

const ALL_FEATURES = [
  { id:'pos',               label:'كاشير POS',           emoji:'🛒', category:'أساسي'   },
  { id:'queue',             label:'الطابور الذكي',        emoji:'🚦', category:'أساسي'   },
  { id:'invoice_print',     label:'طباعة الفاتورة',       emoji:'🖨️', category:'أساسي'   },
  { id:'reports_advanced',  label:'التقارير المتقدمة',    emoji:'📊', category:'تقارير'  },
  { id:'reports_comparison',label:'مقارنة الفترات',       emoji:'📈', category:'تقارير'  },
  { id:'expenses',          label:'إدارة المصاريف',       emoji:'💸', category:'مالي'    },
  { id:'multi_users',       label:'إدارة المستخدمين',     emoji:'👥', category:'إدارة'   },
  { id:'multi_branches',    label:'فروع متعددة',          emoji:'🏢', category:'إدارة'   },
  { id:'whatsapp_notify',   label:'إشعارات واتساب',       emoji:'📲', category:'تواصل'   },
  { id:'loyalty',           label:'نظام النقاط',          emoji:'⭐', category:'عملاء'   },
  { id:'discount',          label:'الخصومات والكوبونات',  emoji:'🎟️', category:'مالي'    },
  { id:'api_access',        label:'API Access',           emoji:'🔌', category:'تقني'    },
  { id:'ai_insights',       label:'تحليلات AI',           emoji:'🤖', category:'تقني'    },
]

const DEFAULT_PLAN_FEATURES: Record<string, string[]> = {
  free:       ['pos','queue'],
  basic:      ['pos','queue','invoice_print','reports_advanced','expenses','multi_users'],
  pro:        ['pos','queue','invoice_print','reports_advanced','reports_comparison','expenses','multi_users','multi_branches','loyalty','discount'],
  enterprise: ALL_FEATURES.map(f => f.id),
}

const PLAN_CONFIG: Record<string, { label: string; color: string; emoji: string; price: number }> = {
  free:       { label: 'مجاني',   color: '#5a7a9a', emoji: '🌱', price: 0   },
  basic:      { label: 'أساسي',   color: '#00d4ff', emoji: '⚡', price: 99  },
  pro:        { label: 'احترافي', color: '#a78bfa', emoji: '💎', price: 199 },
  enterprise: { label: 'مؤسسي',  color: '#f0c040', emoji: '🏆', price: 399 },
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  active:    { label: 'نشط',     color: '#00e5a0' },
  suspended: { label: 'موقوف',  color: '#f0c040' },
  cancelled: { label: 'ملغي',   color: '#ff5566' },
  trial:     { label: 'تجريبي', color: '#00b4d8' },
}

interface Tenant {
  id: string; name: string; slug: string; plan: string; status: string
  phone: string; city: string; created_at: string; sub_end: string | null
  _stats?: { orders: number; revenue: number; users: number }
}

type ViewType = 'overview' | 'tenants' | 'analytics' | 'plans' | 'add'

export default function OwnerScreen() {
  const [session,    setSession]    = useState<any>(null)
  const [view,       setView]       = useState<ViewType>('overview')
  const [tenants,    setTenants]    = useState<Tenant[]>([])
  const [loading,    setLoading]    = useState(true)
  const [toast,      setToast]      = useState('')
  const [search,     setSearch]     = useState('')
  const [planFilter, setPlanFilter] = useState('all')
  const [selected,   setSelected]   = useState<Tenant | null>(null)
  const [showEdit,   setShowEdit]   = useState(false)
  const [saving,     setSaving]     = useState(false)

  // Plan features
  const [planFeatures, setPlanFeatures] = useState<Record<string, string[]>>(DEFAULT_PLAN_FEATURES)
  const [savingPlan,   setSavingPlan]   = useState<string | null>(null)

  // Edit fields
  const [editPlan,   setEditPlan]   = useState('basic')
  const [editStatus, setEditStatus] = useState('active')
  const [editSubEnd, setEditSubEnd] = useState('')
  const [editPhone,  setEditPhone]  = useState('')
  const [editEmail,  setEditEmail]  = useState('')
  const [editTaxRate,setEditTaxRate]= useState('15')

  // Add new tenant
  const [newName,     setNewName]     = useState('')
  const [newSlug,     setNewSlug]     = useState('')
  const [newPhone,    setNewPhone]    = useState('')
  const [newCity,     setNewCity]     = useState('')
  const [newPlan,     setNewPlan]     = useState('basic')
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [addLoading,  setAddLoading]  = useState(false)

  const [globalStats, setGlobalStats] = useState({
    totalTenants: 0, activeTenants: 0, totalRevenue: 0,
    totalOrders: 0, trialTenants: 0, expiringSoon: 0,
    planBreakdown: {} as Record<string, number>,
  })

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadAll()
    loadPlanFeatures()
  }

  async function loadAll() {
    setLoading(true)
    const { data: td } = await supabase.from('tenants').select('*').order('created_at', { ascending: false })
    if (!td) { setLoading(false); return }

    const enriched = await Promise.all(td.map(async t => {
      const [oR, uR] = await Promise.all([
        supabase.from('orders').select('total,created_at').eq('tenant_id', t.id).order('created_at', { ascending: false }).limit(100),
        supabase.from('users').select('id', { count: 'exact' }).eq('tenant_id', t.id),
      ])
      return {
        ...t,
        _stats: {
          orders:  oR.data?.length || 0,
          revenue: oR.data?.reduce((s, o) => s + (o.total || 0), 0) || 0,
          users:   uR.count || 0,
        }
      }
    }))

    setTenants(enriched)
    const now = Date.now()
    const pb: Record<string, number> = {}
    let act = 0, tri = 0, exp = 0, rev = 0, ord = 0
    enriched.forEach(t => {
      pb[t.plan] = (pb[t.plan] || 0) + 1
      if (t.status === 'active') act++
      if (t.status === 'trial')  tri++
      if (t.sub_end) { const d = Math.ceil((new Date(t.sub_end).getTime() - now) / 86400000); if (d > 0 && d <= 14) exp++ }
      rev += t._stats?.revenue || 0
      ord += t._stats?.orders  || 0
    })
    setGlobalStats({ totalTenants: enriched.length, activeTenants: act, totalRevenue: rev, totalOrders: ord, trialTenants: tri, expiringSoon: exp, planBreakdown: pb })
    setLoading(false)
  }

  async function loadPlanFeatures() {
    const { data } = await supabase.from('plan_features').select('*')
    if (!data || data.length === 0) {
      const rows = Object.entries(DEFAULT_PLAN_FEATURES).flatMap(([plan, features]) =>
        features.map(f => ({ plan, feature: f, enabled: true }))
      )
      await supabase.from('plan_features').upsert(rows, { onConflict: 'plan,feature' })
      setPlanFeatures(DEFAULT_PLAN_FEATURES)
      return
    }
    const map: Record<string, string[]> = { free: [], basic: [], pro: [], enterprise: [] }
    data.forEach(r => { if (r.enabled && map[r.plan]) map[r.plan].push(r.feature) })
    setPlanFeatures(map)
  }

  async function togglePlanFeature(plan: string, featureId: string) {
    const current = planFeatures[plan] || []
    const enabled  = current.includes(featureId)
    const newList  = enabled ? current.filter(f => f !== featureId) : [...current, featureId]
    setSavingPlan(`${plan}-${featureId}`)
    await supabase.from('plan_features').upsert({ plan, feature: featureId, enabled: !enabled }, { onConflict: 'plan,feature' })
    setPlanFeatures(prev => ({ ...prev, [plan]: newList }))
    setSavingPlan(null)
    showToastMsg(!enabled ? `✅ تم إضافة الميزة لـ ${PLAN_CONFIG[plan].label}` : `🔴 تم إزالة الميزة`)
  }

  async function addTenant() {
    if (!newName || !newSlug || !newUsername || !newPassword) {
      showToastMsg('⚠️ الاسم والـ slug واسم المستخدم وكلمة المرور إجبارية')
      return
    }
    setAddLoading(true)

    const { data: existing } = await supabase.from('tenants').select('id').eq('slug', newSlug).maybeSingle()
    if (existing) { showToastMsg('❌ هذا الـ slug مستخدم'); setAddLoading(false); return }

    const { data: tenant, error: tErr } = await supabase.from('tenants').insert({
      name: newName, slug: newSlug.toLowerCase().replace(/\s/g, ''),
      phone: newPhone, city: newCity, plan: newPlan, status: 'active', tax_rate: 15,
    }).select().single()

    if (tErr || !tenant) { showToastMsg(`❌ ${tErr?.message}`); setAddLoading(false); return }

    const { error: uErr } = await supabase.from('users').insert({
      tenant_id: tenant.id, name: newName,
      username: newUsername, password_hash: newPassword, role: 'owner', active: true,
    })

    if (uErr) { showToastMsg(`❌ ${uErr.message}`); setAddLoading(false); return }

    showToastMsg('✅ تم إضافة المغسلة بنجاح')
    setNewName(''); setNewSlug(''); setNewPhone(''); setNewCity('')
    setNewPlan('basic'); setNewUsername(''); setNewPassword('')
    setAddLoading(false)
    setView('tenants')
    loadAll()
  }

  function openEdit(t: Tenant) {
    setSelected(t); setEditPlan(t.plan || 'basic'); setEditStatus(t.status || 'active')
    setEditSubEnd(t.sub_end ? t.sub_end.slice(0, 10) : ''); setEditPhone(t.phone || '')
    setEditEmail((t as any).email || ''); setEditTaxRate(String((t as any).tax_rate || 15))
    setShowEdit(true)
  }

  async function saveTenant() {
    if (!selected) return
    setSaving(true)
    const { error } = await supabase.from('tenants').update({
      plan: editPlan, status: editStatus, sub_end: editSubEnd || null,
      phone: editPhone, email: editEmail, tax_rate: Number(editTaxRate),
    }).eq('id', selected.id)
    setSaving(false)
    if (!error) { showToastMsg('✅ تم الحفظ'); setShowEdit(false); loadAll() }
    else showToastMsg(`❌ ${error.message}`)
  }

  async function toggleStatus(t: Tenant) {
    const ns = t.status === 'active' ? 'suspended' : 'active'
    await supabase.from('tenants').update({ status: ns }).eq('id', t.id)
    showToastMsg(ns === 'active' ? '🟢 تم تفعيل المغسلة' : '🔴 تم إيقاف المغسلة')
    loadAll()
  }

  async function extendSub(t: Tenant, months: number) {
    const base = t.sub_end ? new Date(t.sub_end) : new Date()
    base.setMonth(base.getMonth() + months)
    await supabase.from('tenants').update({ sub_end: base.toISOString(), status: 'active' }).eq('id', t.id)
    showToastMsg(`✅ تم تمديد الاشتراك ${months} شهر`)
    loadAll()
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const fmt = (n: number) => n.toLocaleString('ar-SA', { maximumFractionDigits: 0 })

  const filteredTenants = tenants.filter(t => {
    if (planFilter !== 'all' && t.plan !== planFilter) return false
    if (search) {
      const s = search.toLowerCase()
      if (!t.name?.toLowerCase().includes(s) && !t.slug?.includes(s) && !t.phone?.includes(s)) return false
    }
    return true
  })

  if (!session) return null

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      {/* Header */}
      <View style={S.header}>
        <View style={S.headerTop}>
          <View style={S.headerIcon}><Text style={{ fontSize: 20 }}>👑</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={S.headerTitle}>لوحة المالك</Text>
            <Text style={S.headerSub}>WashCloud Admin</Text>
          </View>
          <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
            <Text style={S.backBtnText}>← داشبورد</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {([
            { id: 'overview',  l: '📊 عام'    },
            { id: 'tenants',   l: '🏢 مغاسل'  },
            { id: 'analytics', l: '📈 تحليل'  },
            { id: 'plans',     l: '📦 خطط'    },
            { id: 'add',       l: '➕ إضافة'   },
          ] as { id: ViewType; l: string }[]).map(v => (
            <TouchableOpacity key={v.id} onPress={() => setView(v.id)}
              style={[S.tab, view === v.id && S.tabActive]}>
              <Text style={[S.tabText, view === v.id && { color: '#f0c040' }]}>{v.l}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* ══ OVERVIEW ══ */}
      {view === 'overview' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <View style={S.statsGrid}>
            {[
              { l: 'إجمالي المغاسل',   v: globalStats.totalTenants,              color: '#00d4ff', icon: '🏢' },
              { l: 'المغاسل النشطة',   v: globalStats.activeTenants,             color: '#00e5a0', icon: '✅' },
              { l: 'إجمالي الإيرادات', v: `${fmt(globalStats.totalRevenue)} ر.س`, color: '#f0c040', icon: '💰' },
              { l: 'إجمالي الطلبات',   v: fmt(globalStats.totalOrders),           color: '#a78bfa', icon: '🛒' },
              { l: 'في التجربة',        v: globalStats.trialTenants,              color: '#00b4d8', icon: '🔬' },
              { l: 'تنتهي قريباً',     v: globalStats.expiringSoon,              color: '#ff5566', icon: '⚠️' },
            ].map((s, i) => (
              <View key={i} style={[S.statCard, { borderColor: s.color + '25', backgroundColor: s.color + '08' }]}>
                <Text style={{ fontSize: 22, marginBottom: 6 }}>{s.icon}</Text>
                <Text style={[S.statValue, { color: s.color }]}>{loading ? '...' : s.v}</Text>
                <Text style={S.statLabel}>{s.l}</Text>
              </View>
            ))}
          </View>

          {/* Plan breakdown */}
          <View style={S.card}>
            <Text style={S.cardTitle}>📦 توزيع الخطط</Text>
            {Object.entries(PLAN_CONFIG).map(([id, cfg]) => {
              const count = globalStats.planBreakdown[id] || 0
              const pct   = globalStats.totalTenants ? (count / globalStats.totalTenants * 100) : 0
              return (
                <View key={id} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: cfg.color }}>{cfg.emoji} {cfg.label}</Text>
                    <Text style={{ fontSize: 12, color: '#5a7a9a' }}>{count} · {pct.toFixed(0)}%</Text>
                  </View>
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: '#1a2d4a', overflow: 'hidden' }}>
                    <View style={{ height: '100%', borderRadius: 4, backgroundColor: cfg.color, width: `${pct}%` }} />
                  </View>
                </View>
              )
            })}
          </View>

          {/* Recent tenants */}
          <View style={S.card}>
            <View style={S.cardHeader}>
              <Text style={S.cardTitle}>🆕 أحدث المغاسل</Text>
              <TouchableOpacity onPress={() => setView('tenants')}>
                <Text style={{ color: '#00d4ff', fontSize: 11 }}>الكل ←</Text>
              </TouchableOpacity>
            </View>
            {tenants.slice(0, 5).map(t => {
              const plan   = PLAN_CONFIG[t.plan]    || PLAN_CONFIG.basic
              const status = STATUS_CONFIG[t.status] || STATUS_CONFIG.active
              return (
                <TouchableOpacity key={t.id} onPress={() => openEdit(t)} style={S.tenantRow}>
                  <View style={[S.tenantIcon, { backgroundColor: plan.color + '15' }]}>
                    <Text style={{ fontSize: 18 }}>{plan.emoji}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.tenantName}>{t.name}</Text>
                    <Text style={S.tenantSub}>{t.slug} · {t._stats?.orders || 0} طلب</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[S.badge, { color: status.color, borderColor: status.color + '30', backgroundColor: status.color + '15' }]}>{status.label}</Text>
                    <Text style={[S.badge, { color: plan.color, borderColor: plan.color + '30', backgroundColor: plan.color + '15', marginTop: 4 }]}>{plan.label}</Text>
                  </View>
                </TouchableOpacity>
              )
            })}
          </View>
        </ScrollView>
      )}

      {/* ══ TENANTS ══ */}
      {view === 'tenants' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <TextInput style={S.searchInput} placeholder="🔍 ابحث بالاسم أو الـ slug أو الجوال"
            placeholderTextColor="#5a7a9a" value={search} onChangeText={setSearch} />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {['all', 'free', 'basic', 'pro', 'enterprise'].map(p => (
              <TouchableOpacity key={p} onPress={() => setPlanFilter(p)}
                style={[S.filterTab, planFilter === p && { backgroundColor: 'rgba(0,212,255,0.15)', borderColor: 'rgba(0,212,255,0.3)' }]}>
                <Text style={[S.filterTabText, planFilter === p && { color: '#00d4ff' }]}>
                  {p === 'all' ? 'الكل' : PLAN_CONFIG[p]?.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={S.countText}>{filteredTenants.length} مغسلة</Text>

          {loading ? (
            <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
          ) : filteredTenants.map(t => {
            const plan     = PLAN_CONFIG[t.plan]    || PLAN_CONFIG.basic
            const status   = STATUS_CONFIG[t.status] || STATUS_CONFIG.active
            const daysLeft = t.sub_end ? Math.ceil((new Date(t.sub_end).getTime() - Date.now()) / 86400000) : null
            const expiring = daysLeft !== null && daysLeft >= 0 && daysLeft <= 14

            return (
              <View key={t.id} style={[S.tenantCard, expiring && { borderColor: 'rgba(255,85,102,0.3)' }]}>
                <View style={S.tenantCardTop}>
                  <View style={[S.tenantIconLg, { backgroundColor: plan.color + '15', borderColor: plan.color + '30' }]}>
                    <Text style={{ fontSize: 24 }}>{plan.emoji}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={S.tenantName}>{t.name}</Text>
                    <Text style={S.tenantSub}>@{t.slug} · {t.city || '—'}</Text>
                    {t.phone ? <Text style={[S.tenantSub, { color: '#3a5a7a' }]}>📞 {t.phone}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[S.badge, { color: status.color, borderColor: status.color + '30', backgroundColor: status.color + '15' }]}>{status.label}</Text>
                    <Text style={[S.badge, { color: plan.color, borderColor: plan.color + '30', backgroundColor: plan.color + '15', marginTop: 4 }]}>{plan.label}</Text>
                  </View>
                </View>

                <View style={S.statsRow}>
                  {[
                    { l: 'طلبات',    v: t._stats?.orders || 0,       color: '#00d4ff' },
                    { l: 'إيرادات',  v: fmt(t._stats?.revenue || 0), color: '#00e5a0' },
                    { l: 'مستخدمين', v: t._stats?.users || 0,        color: '#a78bfa' },
                    { l: 'الاشتراك', v: daysLeft !== null ? `${daysLeft}ي` : '—', color: daysLeft !== null && daysLeft < 7 ? '#ff5566' : '#f0c040' },
                  ].map((s, i) => (
                    <View key={i} style={S.statMini}>
                      <Text style={[S.statMiniVal, { color: s.color }]}>{s.v}</Text>
                      <Text style={S.statMiniLabel}>{s.l}</Text>
                    </View>
                  ))}
                </View>

                {expiring && (
                  <View style={S.warningBox}>
                    <Text style={S.warningText}>⚠️ الاشتراك ينتهي خلال {daysLeft} يوم</Text>
                  </View>
                )}

                <View style={S.actionRow}>
                  <TouchableOpacity style={S.actionBtn} onPress={() => openEdit(t)}>
                    <Text style={[S.actionBtnText, { color: '#00d4ff' }]}>✏️ تعديل</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[S.actionBtn, {
                    borderColor: t.status === 'active' ? 'rgba(255,85,102,0.2)' : 'rgba(0,229,160,0.2)',
                    backgroundColor: t.status === 'active' ? 'rgba(255,85,102,0.08)' : 'rgba(0,229,160,0.08)'
                  }]} onPress={() => toggleStatus(t)}>
                    <Text style={[S.actionBtnText, { color: t.status === 'active' ? '#ff5566' : '#00e5a0' }]}>
                      {t.status === 'active' ? '🔴 إيقاف' : '🟢 تفعيل'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(240,192,64,0.2)', backgroundColor: 'rgba(240,192,64,0.08)' }]}
                    onPress={() => extendSub(t, 1)}>
                    <Text style={[S.actionBtnText, { color: '#f0c040' }]}>+شهر</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[S.actionBtn, { borderColor: 'rgba(167,139,250,0.2)', backgroundColor: 'rgba(167,139,250,0.08)' }]}
                    onPress={() => extendSub(t, 12)}>
                    <Text style={[S.actionBtnText, { color: '#a78bfa' }]}>+سنة</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )
          })}
        </ScrollView>
      )}

      {/* ══ ANALYTICS ══ */}
      {view === 'analytics' && !loading && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <View style={S.card}>
            <Text style={S.cardTitle}>💰 إيرادات المغاسل</Text>
            {[...tenants].sort((a, b) => (b._stats?.revenue || 0) - (a._stats?.revenue || 0)).slice(0, 10).map((t, i) => {
              const maxR = Math.max(...tenants.map(x => x._stats?.revenue || 0)) || 1
              const pct  = ((t._stats?.revenue || 0) / maxR * 100) || 0
              const plan = PLAN_CONFIG[t.plan] || PLAN_CONFIG.basic
              return (
                <View key={t.id} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 12, color: '#3a5a7a', minWidth: 20 }}>{i + 1}</Text>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#ddeeff' }}>{t.name}</Text>
                      <Text style={{ fontSize: 10, color: plan.color }}>{plan.emoji}</Text>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#00e5a0' }}>{fmt(t._stats?.revenue || 0)} ر.س</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: '#1a2d4a', overflow: 'hidden' }}>
                    <View style={{ height: '100%', borderRadius: 3, backgroundColor: plan.color, width: `${pct}%` }} />
                  </View>
                </View>
              )
            })}
          </View>

          <View style={[S.card, { borderColor: 'rgba(255,85,102,0.2)' }]}>
            <Text style={[S.cardTitle, { color: '#ff5566' }]}>⚠️ اشتراكات تنتهي قريباً</Text>
            {tenants.filter(t => {
              if (!t.sub_end) return false
              const d = Math.ceil((new Date(t.sub_end).getTime() - Date.now()) / 86400000)
              return d >= 0 && d <= 30
            }).sort((a, b) => new Date(a.sub_end!).getTime() - new Date(b.sub_end!).getTime()).map(t => {
              const days = Math.ceil((new Date(t.sub_end!).getTime() - Date.now()) / 86400000)
              return (
                <View key={t.id} style={[S.tenantRow, { backgroundColor: days <= 7 ? 'rgba(255,85,102,0.06)' : 'rgba(240,192,64,0.06)', borderColor: days <= 7 ? 'rgba(255,85,102,0.2)' : 'rgba(240,192,64,0.2)' }]}>
                  <Text style={{ fontSize: 20 }}>{days <= 7 ? '🔴' : '⚠️'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={S.tenantName}>{t.name}</Text>
                    <Text style={S.tenantSub}>{t.phone}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: days <= 7 ? '#ff5566' : '#f0c040' }}>{days} يوم</Text>
                    <TouchableOpacity onPress={() => extendSub(t, 1)} style={{ marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: 'rgba(0,212,255,0.1)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)' }}>
                      <Text style={{ fontSize: 10, color: '#00d4ff', fontWeight: '700' }}>تمديد</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )
            })}
          </View>
        </ScrollView>
      )}

      {/* ══ PLANS ══ */}
      {view === 'plans' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          {Object.entries(PLAN_CONFIG).map(([planId, cfg]) => (
            <View key={planId} style={[S.card, { borderColor: cfg.color + '25' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: cfg.color + '15', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 22 }}>{cfg.emoji}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '900', color: cfg.color }}>{cfg.label}</Text>
                  <Text style={{ fontSize: 11, color: '#5a7a9a' }}>{cfg.price} ر.س/شهر · {(planFeatures[planId] || []).length} ميزة</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {ALL_FEATURES.map(f => {
                  const enabled = (planFeatures[planId] || []).includes(f.id)
                  const isSv    = savingPlan === `${planId}-${f.id}`
                  return (
                    <TouchableOpacity key={f.id} onPress={() => togglePlanFeature(planId, f.id)} disabled={!!isSv}
                      style={{ width: '47%', flexDirection: 'row', alignItems: 'center', gap: 7, padding: 8, borderRadius: 10, backgroundColor: enabled ? 'rgba(0,229,160,0.06)' : 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: enabled ? 'rgba(0,229,160,0.25)' : '#1a2d4a', opacity: isSv ? 0.5 : 1 }}>
                      <View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: enabled ? '#00e5a0' : 'transparent', borderWidth: 2, borderColor: enabled ? '#00e5a0' : '#3a5a7a', alignItems: 'center', justifyContent: 'center' }}>
                        {enabled && <Text style={{ fontSize: 9, color: '#000', fontWeight: '900' }}>✓</Text>}
                      </View>
                      <Text style={{ fontSize: 10, fontWeight: '600', color: enabled ? '#ddeeff' : '#5a7a9a' }}>{f.emoji} {f.label}</Text>
                    </TouchableOpacity>
                  )
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {/* ══ ADD TENANT ══ */}
      {view === 'add' && (
        <ScrollView contentContainerStyle={{ padding: 14 }}>
          <View style={S.card}>
            <Text style={S.cardTitle}>🏢 بيانات المغسلة</Text>

            <Text style={S.fieldLabel}>اسم المغسلة *</Text>
            <TextInput style={S.input} placeholder="مغسلة النجمة" placeholderTextColor="#5a7a9a"
              value={newName} onChangeText={v => {
                setNewName(v)
                setNewSlug(v.toLowerCase().replace(/\s/g, '-').replace(/[^a-z0-9-]/g, ''))
              }} />

            <Text style={S.fieldLabel}>الـ Slug (رابط فريد) *</Text>
            <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="al-najma" placeholderTextColor="#5a7a9a"
              value={newSlug} onChangeText={v => setNewSlug(v.toLowerCase().replace(/\s/g, '-').replace(/[^a-z0-9-]/g, ''))} />

            <Text style={S.fieldLabel}>رقم الجوال</Text>
            <TextInput style={S.input} placeholder="05XXXXXXXX" placeholderTextColor="#5a7a9a"
              value={newPhone} onChangeText={setNewPhone} keyboardType="phone-pad" />

            <Text style={S.fieldLabel}>المدينة</Text>
            <TextInput style={S.input} placeholder="الرياض" placeholderTextColor="#5a7a9a"
              value={newCity} onChangeText={setNewCity} />

            <Text style={S.fieldLabel}>الخطة</Text>
            <View style={S.planGrid}>
              {Object.entries(PLAN_CONFIG).map(([id, cfg]) => (
                <TouchableOpacity key={id} onPress={() => setNewPlan(id)}
                  style={[S.planCard, newPlan === id && { borderColor: cfg.color, backgroundColor: cfg.color + '15' }]}>
                  <Text style={{ fontSize: 20 }}>{cfg.emoji}</Text>
                  <Text style={[S.planLabel, newPlan === id && { color: cfg.color }]}>{cfg.label}</Text>
                  <Text style={S.planPrice}>{cfg.price} ر.س</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={S.card}>
            <Text style={S.cardTitle}>👤 حساب المدير</Text>

            <Text style={S.fieldLabel}>اسم المستخدم *</Text>
            <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="admin" placeholderTextColor="#5a7a9a"
              value={newUsername} onChangeText={setNewUsername} autoCapitalize="none" />

            <Text style={S.fieldLabel}>كلمة المرور *</Text>
            <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="••••••••" placeholderTextColor="#5a7a9a"
              value={newPassword} onChangeText={setNewPassword} secureTextEntry />
          </View>

          <TouchableOpacity style={S.addBtn} onPress={addTenant} disabled={addLoading}>
            {addLoading ? <ActivityIndicator color="#000" /> : <Text style={S.addBtnText}>🏢 إضافة المغسلة</Text>}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* ══ EDIT MODAL ══ */}
      <Modal visible={showEdit} transparent animationType="slide" onRequestClose={() => setShowEdit(false)}>
        <View style={S.modalOverlay}>
          <ScrollView>
            <View style={S.modalBox}>
              <Text style={S.modalTitle}>✏️ {selected?.name}</Text>
              <Text style={S.modalSub}>@{selected?.slug}</Text>

              <Text style={S.fieldLabel}>📦 الخطة</Text>
              <View style={S.planGrid}>
                {Object.entries(PLAN_CONFIG).map(([id, cfg]) => (
                  <TouchableOpacity key={id} onPress={() => setEditPlan(id)}
                    style={[S.planCard, editPlan === id && { borderColor: cfg.color, backgroundColor: cfg.color + '15' }]}>
                    <Text style={{ fontSize: 18 }}>{cfg.emoji}</Text>
                    <Text style={[S.planLabel, editPlan === id && { color: cfg.color }]}>{cfg.label}</Text>
                    <Text style={S.planPrice}>{cfg.price} ر.س</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={S.fieldLabel}>🔘 الحالة</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {Object.entries(STATUS_CONFIG).map(([id, cfg]) => (
                  <TouchableOpacity key={id} onPress={() => setEditStatus(id)}
                    style={[S.statusBtn, editStatus === id && { borderColor: cfg.color, backgroundColor: cfg.color + '15' }]}>
                    <Text style={[S.statusBtnText, editStatus === id && { color: cfg.color }]}>{cfg.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={S.fieldLabel}>📅 انتهاء الاشتراك</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="YYYY-MM-DD"
                placeholderTextColor="#5a7a9a" value={editSubEnd} onChangeText={setEditSubEnd} />

              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {[1, 3, 6, 12].map(m => (
                  <TouchableOpacity key={m} style={S.extendBtn} onPress={() => {
                    const b = editSubEnd ? new Date(editSubEnd) : new Date()
                    b.setMonth(b.getMonth() + m)
                    setEditSubEnd(b.toISOString().slice(0, 10))
                  }}>
                    <Text style={S.extendBtnText}>+{m}ش</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={S.fieldLabel}>📞 الجوال</Text>
              <TextInput style={S.input} placeholder="05XXXXXXXX" placeholderTextColor="#5a7a9a"
                value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" />

              <Text style={S.fieldLabel}>📧 البريد</Text>
              <TextInput style={[S.input, { textAlign: 'left' }]} placeholder="info@..." placeholderTextColor="#5a7a9a"
                value={editEmail} onChangeText={setEditEmail} keyboardType="email-address" />

              <Text style={S.fieldLabel}>🏛️ نسبة الضريبة %</Text>
              <TextInput style={S.input} placeholder="15" placeholderTextColor="#5a7a9a"
                value={editTaxRate} onChangeText={setEditTaxRate} keyboardType="numeric" />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity style={S.cancelBtn} onPress={() => setShowEdit(false)}>
                  <Text style={S.cancelBtnText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity style={S.saveBtn} onPress={saveTenant} disabled={saving}>
                  {saving ? <ActivityIndicator color="#000" /> : <Text style={S.saveBtnText}>💾 حفظ</Text>}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

const S = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#030a14' },
  header:        { padding: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(240,192,64,0.2)', backgroundColor: '#0a1628' },
  headerTop:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  headerIcon:    { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(240,192,64,0.2)', alignItems: 'center', justifyContent: 'center' },
  headerTitle:   { fontSize: 16, fontWeight: '900', color: '#f0c040' },
  headerSub:     { fontSize: 10, color: '#5a7a9a' },
  backBtn:       { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: '#1a2d4a' },
  backBtnText:   { fontSize: 11, color: '#5a7a9a' },
  tab:           { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 5 },
  tabActive:     { backgroundColor: 'rgba(240,192,64,0.15)', borderColor: 'rgba(240,192,64,0.3)' },
  tabText:       { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  statsGrid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  statCard:      { width: '47%', borderRadius: 16, padding: 14, borderWidth: 1 },
  statValue:     { fontSize: 20, fontWeight: '900', marginBottom: 2 },
  statLabel:     { fontSize: 11, color: '#5a7a9a' },
  card:          { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#1a2d4a' },
  cardHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardTitle:     { fontSize: 13, fontWeight: '900', color: '#ddeeff', marginBottom: 12 },
  tenantRow:     { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.02)', borderWidth: 1, borderColor: '#1a2d4a', marginBottom: 8 },
  tenantIcon:    { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tenantIconLg:  { width: 46, height: 46, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tenantName:    { fontSize: 13, fontWeight: '700', color: '#ddeeff' },
  tenantSub:     { fontSize: 10, color: '#5a7a9a' },
  badge:         { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, overflow: 'hidden' },
  tenantCard:    { backgroundColor: '#0b1528', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#1a2d4a', marginBottom: 12 },
  tenantCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  statsRow:      { flexDirection: 'row', gap: 6, marginBottom: 12 },
  statMini:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 10, padding: 8, alignItems: 'center' },
  statMiniVal:   { fontSize: 13, fontWeight: '900' },
  statMiniLabel: { fontSize: 9, color: '#3a5a7a', marginTop: 1 },
  warningBox:    { padding: 8, borderRadius: 10, backgroundColor: 'rgba(255,85,102,0.08)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.25)', marginBottom: 12 },
  warningText:   { fontSize: 11, color: '#ff5566', fontWeight: '700' },
  actionRow:     { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  actionBtn:     { flex: 1, padding: 9, borderRadius: 10, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', alignItems: 'center' },
  actionBtnText: { fontSize: 11, fontWeight: '700' },
  searchInput:   { backgroundColor: '#0b1528', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 10, color: '#ddeeff', fontSize: 13, marginBottom: 10, textAlign: 'right' },
  filterTab:     { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1, borderColor: '#1a2d4a', marginLeft: 6 },
  filterTabText: { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  countText:     { fontSize: 11, color: '#5a7a9a', marginBottom: 10 },
  fieldLabel:    { fontSize: 11, color: '#5a7a9a', marginBottom: 6 },
  input:         { backgroundColor: '#111e33', borderWidth: 1, borderColor: '#1a2d4a', borderRadius: 10, padding: 11, color: '#ddeeff', fontSize: 14, marginBottom: 12, textAlign: 'right' },
  planGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  planCard:      { width: '47%', padding: 10, borderRadius: 12, borderWidth: 1.5, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.02)', alignItems: 'center', gap: 4 },
  planLabel:     { fontSize: 12, fontWeight: '700', color: '#8aaac8' },
  planPrice:     { fontSize: 10, color: '#5a7a9a' },
  addBtn:        { backgroundColor: '#f0c040', borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 30 },
  addBtnText:    { fontSize: 16, fontWeight: '900', color: '#000' },
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)' },
  modalBox:      { backgroundColor: '#0b1528', margin: 16, marginTop: 60, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: '#1a2d4a' },
  modalTitle:    { fontSize: 16, fontWeight: '900', color: '#ddeeff', textAlign: 'center', marginBottom: 4 },
  modalSub:      { fontSize: 11, color: '#5a7a9a', textAlign: 'center', marginBottom: 16 },
  statusBtn:     { flex: 1, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  statusBtnText: { fontSize: 11, fontWeight: '700', color: '#5a7a9a' },
  extendBtn:     { flex: 1, padding: 6, borderRadius: 8, backgroundColor: 'rgba(0,212,255,0.08)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.2)', alignItems: 'center' },
  extendBtnText: { fontSize: 11, fontWeight: '700', color: '#00d4ff' },
  cancelBtn:     { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: '#1a2d4a', alignItems: 'center' },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#5a7a9a' },
  saveBtn:       { flex: 2, padding: 12, borderRadius: 12, backgroundColor: '#f0c040', alignItems: 'center' },
  saveBtnText:   { fontSize: 14, fontWeight: '900', color: '#000' },
  toast:         { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:     { fontSize: 13, fontWeight: '700', color: '#fff' },
})