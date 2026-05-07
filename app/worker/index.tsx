import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, Vibration } from 'react-native'
import { router } from 'expo-router'
import { supabase } from '../../lib/supabase'
import { getSession } from '../../lib/session'

interface Job {
  id: string
  vehicle_plate: string
  status: string
  created_at: string
  orders?: { total: number; order_items: { service_name: string; qty: number }[] }
}

export default function WorkerScreen() {
  const [session, setSession] = useState<any>(null)
  const [jobs,    setJobs]    = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [worker,  setWorker]  = useState<any>(null)
  const [toast,   setToast]   = useState('')

  useEffect(() => { loadSession() }, [])

  async function loadSession() {
    const s = await getSession()
    if (!s) { router.replace('/(auth)/login'); return }
    setSession(s)
    loadWorker(s)
    loadJobs(s.tenant_id)

    // Realtime
    const channel = supabase.channel('worker-queue')
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'queue'
      }, () => {
        loadJobs(s.tenant_id)
        Vibration.vibrate(500)
        showToastMsg('🚗 طلب جديد!')
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }

  async function loadWorker(s: any) {
    const { data } = await supabase.from('workers')
      .select('*').eq('tenant_id', s.tenant_id)
      .eq('name', s.user.name).maybeSingle()
    setWorker(data)
  }

  async function loadJobs(tenant_id: string) {
    const { data } = await supabase
      .from('queue')
      .select('*, orders(total, order_items(service_name, qty))')
      .eq('tenant_id', tenant_id)
      .in('status', ['waiting', 'in_progress'])
      .order('created_at', { ascending: true })
    setJobs(data || [])
    setLoading(false)
  }

  async function startJob(id: string) {
    await supabase.from('queue').update({ status: 'in_progress' }).eq('id', id)
    if (worker) await supabase.from('workers').update({ busy: true }).eq('id', worker.id)
    if (session) loadJobs(session.tenant_id)
    showToastMsg('🔄 تم البدء بالطلب')
  }

  async function finishJob(id: string) {
    await supabase.from('queue').update({
      status: 'done', done_at: new Date().toISOString()
    }).eq('id', id)
    if (worker) {
      await supabase.from('workers').update({
        busy: false, jobs_done: (worker.jobs_done || 0) + 1
      }).eq('id', worker.id)
      setWorker((prev: any) => prev ? { ...prev, jobs_done: (prev.jobs_done || 0) + 1, busy: false } : prev)
    }
    if (session) loadJobs(session.tenant_id)
    showToastMsg('✅ تم إنهاء الطلب')
  }

  function showToastMsg(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  const waitingJobs     = jobs.filter(j => j.status === 'waiting')
  const inProgressJobs  = jobs.filter(j => j.status === 'in_progress')

  return (
    <View style={S.screen}>
      {toast !== '' && <View style={S.toast}><Text style={S.toastText}>{toast}</Text></View>}

      <View style={S.header}>
        <TouchableOpacity style={S.backBtn} onPress={() => router.replace('/(tabs)/dashboard')}>
          <Text style={S.backBtnText}>←</Text>
        </TouchableOpacity>
        <Text style={S.headerTitle}>👷 شاشة العامل</Text>
        {worker && (
          <View style={[S.statusBadge, { backgroundColor: worker.busy ? 'rgba(240,192,64,0.15)' : 'rgba(0,229,160,0.15)', borderColor: worker.busy ? 'rgba(240,192,64,0.3)' : 'rgba(0,229,160,0.3)' }]}>
            <Text style={[S.statusText, { color: worker.busy ? '#f0c040' : '#00e5a0' }]}>
              {worker.busy ? '🔄 مشغول' : '✅ فاضي'}
            </Text>
          </View>
        )}
      </View>

      {/* Worker stats */}
      {worker && (
        <View style={S.workerCard}>
          <View style={S.workerInfo}>
            <View style={S.workerAvatar}>
              <Text style={{ fontSize: 24 }}>👷</Text>
            </View>
            <View>
              <Text style={S.workerName}>{worker.name}</Text>
              <Text style={S.workerStats}>🛒 {worker.jobs_done} طلب منجز اليوم</Text>
            </View>
          </View>
          <View style={S.statsRow}>
            <View style={S.statMini}>
              <Text style={[S.statVal, { color: '#f0c040' }]}>{waitingJobs.length}</Text>
              <Text style={S.statLabel}>انتظار</Text>
            </View>
            <View style={S.statMini}>
              <Text style={[S.statVal, { color: '#00d4ff' }]}>{inProgressJobs.length}</Text>
              <Text style={S.statLabel}>جاري</Text>
            </View>
            <View style={S.statMini}>
              <Text style={[S.statVal, { color: '#00e5a0' }]}>{worker.jobs_done}</Text>
              <Text style={S.statLabel}>منجز</Text>
            </View>
          </View>
        </View>
      )}

      {loading ? (
        <ActivityIndicator color="#00d4ff" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 14 }}>

          {/* In progress */}
          {inProgressJobs.length > 0 && (
            <View style={{ marginBottom: 20 }}>
              <Text style={S.sectionTitle}>🔄 جاري الآن</Text>
              {inProgressJobs.map(job => (
                <View key={job.id} style={[S.jobCard, { borderColor: 'rgba(0,212,255,0.3)' }]}>
                  <View style={S.jobTop}>
                    <View style={S.plateBox}>
                      <Text style={S.plate}>{job.vehicle_plate}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      {job.orders?.order_items?.map((i, idx) => (
                        <Text key={idx} style={S.serviceText}>• {i.service_name} ×{i.qty}</Text>
                      ))}
                    </View>
                  </View>
                  <TouchableOpacity style={S.finishBtn} onPress={() => finishJob(job.id)}>
                    <Text style={S.finishBtnText}>✅ تم الانتهاء</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {/* Waiting */}
          {waitingJobs.length > 0 && (
            <View>
              <Text style={S.sectionTitle}>⏳ في الانتظار ({waitingJobs.length})</Text>
              {waitingJobs.map(job => (
                <View key={job.id} style={[S.jobCard, { borderColor: 'rgba(240,192,64,0.2)' }]}>
                  <View style={S.jobTop}>
                    <View style={[S.plateBox, { borderColor: 'rgba(240,192,64,0.3)', backgroundColor: 'rgba(240,192,64,0.1)' }]}>
                      <Text style={[S.plate, { color: '#f0c040' }]}>{job.vehicle_plate}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      {job.orders?.order_items?.map((i, idx) => (
                        <Text key={idx} style={S.serviceText}>• {i.service_name} ×{i.qty}</Text>
                      ))}
                      <Text style={S.timeText}>
                        {new Date(job.created_at).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity style={S.startBtn} onPress={() => startJob(job.id)}>
                    <Text style={S.startBtnText}>🔄 ابدأ</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {jobs.length === 0 && (
            <View style={S.empty}>
              <Text style={{ fontSize: 48, marginBottom: 12 }}>✅</Text>
              <Text style={S.emptyText}>لا توجد طلبات حالياً</Text>
              <Text style={S.emptySubText}>سيتم إشعارك عند وصول طلب جديد</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  )
}

const S = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: '#060d1a' },
  header:        { backgroundColor: '#0b1528', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(0,212,255,0.1)' },
  backBtn:       { width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: '#1a2d4a', backgroundColor: 'rgba(255,255,255,0.04)', alignItems: 'center', justifyContent: 'center' },
  backBtnText:   { color: '#8aaac8', fontSize: 18 },
  headerTitle:   { fontSize: 16, fontWeight: '900', color: '#00d4ff', flex: 1 },
  statusBadge:   { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText:    { fontSize: 11, fontWeight: '700' },
  workerCard:    { backgroundColor: '#0b1528', margin: 14, marginBottom: 0, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#1a2d4a' },
  workerInfo:    { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  workerAvatar:  { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(0,229,160,0.15)', borderWidth: 1.5, borderColor: 'rgba(0,229,160,0.3)', alignItems: 'center', justifyContent: 'center' },
  workerName:    { fontSize: 16, fontWeight: '900', color: '#ddeeff', marginBottom: 2 },
  workerStats:   { fontSize: 12, color: '#5a7a9a' },
  statsRow:      { flexDirection: 'row', gap: 8 },
  statMini:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: 10, padding: 10, alignItems: 'center' },
  statVal:       { fontSize: 18, fontWeight: '900', marginBottom: 2 },
  statLabel:     { fontSize: 10, color: '#5a7a9a' },
  sectionTitle:  { fontSize: 12, fontWeight: '700', color: '#5a7a9a', marginBottom: 10, letterSpacing: 1 },
  jobCard:       { backgroundColor: '#0b1528', borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1 },
  jobTop:        { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  plateBox:      { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(0,212,255,0.3)', backgroundColor: 'rgba(0,212,255,0.1)', alignItems: 'center', minWidth: 90 },
  plate:         { fontSize: 16, fontWeight: '900', color: '#00d4ff', letterSpacing: 2 },
  serviceText:   { fontSize: 12, color: '#8aaac8', marginBottom: 2 },
  timeText:      { fontSize: 10, color: '#3a5a7a', marginTop: 4 },
  startBtn:      { padding: 12, borderRadius: 12, backgroundColor: 'rgba(0,212,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,212,255,0.3)', alignItems: 'center' },
  startBtnText:  { fontSize: 14, fontWeight: '900', color: '#00d4ff' },
  finishBtn:     { padding: 12, borderRadius: 12, backgroundColor: 'rgba(0,229,160,0.15)', borderWidth: 1, borderColor: 'rgba(0,229,160,0.3)', alignItems: 'center' },
  finishBtnText: { fontSize: 14, fontWeight: '900', color: '#00e5a0' },
  empty:         { alignItems: 'center', padding: 60 },
  emptyText:     { color: '#5a7a9a', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  emptySubText:  { color: '#3a5a7a', fontSize: 12 },
  toast:         { position: 'absolute', top: 60, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 20, backgroundColor: '#00d4ff', zIndex: 100 },
  toastText:     { fontSize: 13, fontWeight: '700', color: '#fff' },
})