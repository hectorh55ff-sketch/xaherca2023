// js/config.js
const SUPABASE_URL = 'https://hanamjgoztionetdttsi.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_1MVs4iqFLbztVBARt1waag_Sxj3ooJJ';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function formatoUSD(valor) {
  const num = Number(valor || 0);
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatoVES(valor) {
  const num = Number(valor || 0);
  return `Bs. ${num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}
