
/* ==========================================
   OFICINA DO CORTE
   CONFIGURAÇÃO DO SUPABASE
========================================== */

import { createClient } from
    "https://esm.sh/@supabase/supabase-js@2";

// ==========================================
// DADOS DO SEU PROJETO SUPABASE
// ==========================================

// Cole a Project URL abaixo
const SUPABASE_URL =
    "https://hhbzsgjakazwzxxxbxes.supabase.co";

// Cole a Publishable Key abaixo
const SUPABASE_KEY =
    "sb_publishable_6RsxqoiSrND2Li3ZUSk3YA_HOTp9RCD";

// ==========================================
// INICIALIZAR CONEXÃO
// ==========================================

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

console.log("Cliente Supabase inicializado!");
    