import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession, clearSession, Session } from '../../lib/session'

const MENU_BY_ROLE: Record<string, { label: string; icon: string; href: string; color: string }[]> = {
  owner: [
    { label: 'كاشير POS',   icon: '🛒', href: '/(tabs)/pos',       color: '#00d4ff' },
    { label: 'الطوابير',    icon: '🚦', href: '/(tabs)/queue',     color: '#00e5a0' },
    { label: 'الطلبات',     icon: '📋', href: '/(tabs)/orders',    color: '#a78bfa' },
    { label: 'العملاء',     icon: '👥', href: '/(tabs)/customers', color: '#f0c040' },
    { label: 'الخدمات',     icon: '⚙️', href: '/(tabs)/services',  color: '#ff5566' },
    { label: 'التقارير',    icon: '📊', href: '/(tabs)/reports',   color: '#00d4ff' },
    { label: 'العمال',      icon: '👷', href: '/(tabs)/workers',   color: '#00e5a0' },
    { label: 'المصاريف',    icon: '💸', href: '/(tabs)/expenses',  color: '#f0c040' },
    { label: 'الفروع',      icon: '🏢', href: '/(tabs)/branches',  color: '#00d4ff' },
    { label: 'المستخدمين',  icon: '👥', href: '/(tabs)/users',     color: '#a78bfa' },
    { label: 'الإعدادات',   icon: '⚙️', href: '/(tabs)/settings',  color: '#8aaac8' },
    { label: 'شاشة العامل', icon: '📱', href: '/worker',           color: '#a78bfa' },
    { label: 'لوحة المالك', icon: '👑', href: '/(tabs)/owner',     color: '#f0c040' },
  ],
  manager: [
    { label: 'كاشير POS',   icon: '🛒', href: '/(tabs)/pos',       color: '#00d4ff' },
    { label: 'الطوابير',    icon: '🚦', href: '/(tabs)/queue',     color: '#00e5a0' },
    { label: 'الطلبات',     icon: '📋', href: '/(tabs)/orders',    color: '#a78bfa' },
    { label: 'العملاء',     icon: '👥', href: '/(tabs)/customers', color: '#f0c040' },
    { label: 'الخدمات',     icon: '⚙️', href: '/(tabs)/services',  color: '#ff5566' },
    { label: 'التقارير',    icon: '📊', href: '/(tabs)/reports',   color: '#00d4ff' },
    { label: 'العمال',      icon: '👷', href: '/(tabs)/workers',   color: '#00e5a0' },
    { label: 'المصاريف',    icon: '💸', href: '/(tabs)/expenses',  color: '#f0c040' },
    { label: 'شاشة العامل', icon: '📱', href: '/worker',           color: '#a78bfa' },
  ],
  cashier: [
    { label: 'كاشير POS',   icon: '🛒', href: '/(tabs)/pos',       color: '#00d4ff' },
    { label: 'الطوابير',    icon: '🚦', href: '/(tabs)/queue',     color: '#00e5a0' },
    { label: 'الطلبات',     icon: '📋', href: '/(tabs)/orders',    color: '#a78bfa' },
    { label: 'العملاء',     icon: '👥', href: '/(tabs)/customers', color: '#f0c040' },
    { label: 'شاشة العامل', icon: '📱', href: '/worker',           color: '#a78bfa' },
  ],
  worker: [
    { label: 'شاشة العامل', icon: '📱', href: '/worker',           color: '#a78bfa' },
    { label: 'الطوابير',    icon: '🚦', href: '/(tabs)/queue',     color: '#00e5a0' },
  ],
}

const ROLE_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  owner:   { label: 'مالك المغسلة', icon: '👑', color: '#f0c040' },
  manager: { label: 'مشرف',         icon: '🔵', color: '#00d4ff' },
  cashier: { label: 'كاشير',        icon: '🟢', color: '#00e5a0' },
  worker:  { label: 'عامل',         icon: '🔧', color: '#8aaac8' },
}

const CARDS = [
  { label: 'طلبات اليوم',    key: 'orders',    icon: '🛒', color: '#00d4ff' },
  { label: 'إيرادات اليوم',  key: 'revenue',   icon: '💰', color: '#00e5a0' },
  { label: 'إجمالي العملاء', key: 'customers', icon: '👥', color: '#a78bfa' },
  { label: 'في الطابور',     key: 'queue',     icon: '🚦', color: '#f0c040' },
]

export default function DashboardScreen() {
  const [session,  setSession]  = useState<Session | null>(null)
  const [stats,    setStats]    = useState({ orders: 0, revenue: 0, customers: 0, queue: 0 })
  const [loading,  setLoading]  = useState(true)

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadStats(s)
  }

  async function loadStats(s: Session) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const todayStr = today.toISOString()

    const [orders, customers, queue] = await Promise.all([
      supabase.from('orders')
        .select('total')
        .eq('tenant_id', s.tenant_id)
        .gte('created_at', todayStr),
      supabase.from('customers')
        .select('id', { count: 'exact' })
        .eq('tenant_id', s.tenant_id),
      supabase.from('queue')
        .select('id', { count: 'exact' })
        .eq('tenant_id', s.tenant_id)
        .eq('status', 'waiting'),
    ])

    const revenue = orders.data?.reduce((s, o) => s + (o.total || 0), 0) || 0
    setStats({
      orders:    orders.data?.length || 0,
      revenue,
      customers: customers.count || 0,
      queue:     queue.count || 0,
    })
    setLoading(false)
  }

  async function handleLogout() {
    await clearSession()
    router.replace('/(auth)/login')
  }

  function getStatValue(key: string) {
    if (loading) return '...'
    if (key === 'revenue') return `${stats.revenue.toLocaleString('ar')} ر.س`
    return String(stats[key as keyof typeof stats])
  }

  if (!session) return null

  const role     = session.user.role
  const menu     = MENU_BY_ROLE[role] || MENU_BY_ROLE.cashier
  const roleInfo = ROLE_LABELS[role]  || ROLE_LABELS.cashier

  return (
    <View style={S.screen}>
      <View style={S.header}>
        <View style={S.headerLeft}>
          <View style={S.headerIcon}><Text style={{ fontSize: 18 }}>🚿</Text></View>
          <View>
            <Text style={S.headerTitle}>WashCloud</Text>
            <Text style={S.headerSub}>{session.tenant_name}</Text>
          </View>
        </View>
        <View style={S.headerRight}>
          <Text style={S.userName}>{session.user.name}</Text>
          <TouchableOpacity style={S.logoutBtn} onPress={handleLogout}>
            <Text style={S.logoutBtnText}>خروج</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>

        <View style={[S.roleBadge, { borderColor: roleInfo.color + '40', backgroundColor: roleInfo.color + '10' }]}>
          <Text style={[S.roleBadgeText, { color: roleInfo.color }]}>
            {roleInfo.icon} {roleInfo.label} — {session.user.name}
          </Text>
        </View>

        {(role === 'owner' || role === 'manager') && (
          <View style={S.statsGrid}>
            {CARDS.map(c => (
              <View key={c.label} style={[S.statCard, { borderColor: c.color + '20', backgroundColor: c.color + '08' }]}>
                <Text style={{ fontSize: 22, marginBottom: 6 }}>{c.icon}</Text>
                <Text style={[S.statValue, { color: c.color }]}>{getStatValue(c.key)}</Text>
                <Text style={S.statLabel}>{c.label}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={S.menuTitle}>القائمة الرئيسية</Text>
        <View style={S.menuGrid}>
          {menu.map(m => (
            <TouchableOpacity
              key={m.label}
              style={[S.menuCard, { borderColor: m.color + '20', backgroundColor: m.color + '08' }]}
              onPress={() => router.push(m.href as any)}>
              <Text style={{ fontSize: 26 }}>{m.icon}</Text>
              <Text style={[S.menuLabel, { color: m.color }]}>{m.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

      </ScrollView>
    </View>
  )
}

const S = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#060d1a' },
  header:        { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  headerLeft:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerIcon:    { width: 38, height: 38, borderRadius: 11, backgroundColor: '#00d4ff', alignItems: 'center', justifyContent: 'center' },
  headerTitle:   { fontSize: 15, fontWeight: '900', color: '#00d4ff' },
  headerSub:     { fontSize: 10, color: '#5a7a9a' },
  headerRight:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userName:      { fontSize: 12, color: '#8aaac8' },
  logoutBtn:     { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9, backgroundColor: 'rgba(255,85,102,0.1)', borderWidth: 1, borderColor: 'rgba(255,85,102,0.2)' },
  logoutBtnText: { fontSize: 11, fontWeight: '700', color: '#ff5566' },
  roleBadge:     { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12, borderWidth: 1, marginBottom: 16, alignItems: 'center' },
  roleBadgeText: { fontSize: 13, fontWeight: '700' },
  statsGrid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  statCard:      { width: '47%', borderRadius: 16, padding: 14, borderWidth: 1 },
  statValue:     { fontSize: 20, fontWeight: '900', marginBottom: 2 },
  statLabel:     { fontSize: 11, color: '#5a7a9a' },
  menuTitle:     { fontSize: 11, color: '#5a7a9a', fontWeight: '700', marginBottom: 10, letterSpacing: 1 },
  menuGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  menuCard:      { width: '30%', borderRadius: 16, padding: 14, borderWidth: 1, alignItems: 'center', gap: 7 },
  menuLabel:     { fontSize: 11, fontWeight: '700', textAlign: 'center' },
})