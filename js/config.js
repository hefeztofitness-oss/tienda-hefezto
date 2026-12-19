// Datos de la tienda. Es lo único que hay que editar para conectarla.
export const CONFIG = {
  storeName: 'Hefezto',

  // WhatsApp que recibe los pedidos: solo números, con clave de país (México: 52).
  // Ejemplo: '529991234567'. Vacío = WhatsApp abre el pedido y el cliente elige el contacto.
  whatsapp: '',

  // Supabase (Project Settings → API). La llave "publishable" (o "anon") es pública por diseño.
  // Vacío = la tienda lee los productos de data/products.json.
  supabaseUrl: 'https://jutrmmmpjikxnzadbjuq.supabase.co',
  supabaseKey: 'sb_publishable__jRXidJWVRTWSLOwJkXOnw_SY65OiAj',
};
