// js/config.js
const SUPABASE_URL = 'https://hanamjgoztionetdttsi.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhhbmFtamdvenRpb25ldGR0dHNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2NDg3NjksImV4cCI6MjExMTIyNDc2OX0.KmVGJzrN5YvQ24FhtmMIDcFIt30segIKVHRKbWnzL9w';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function formatoVES(monto) {
  const num = Number(monto || 0);
  return `Bs. ${num.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  })}`;
}
