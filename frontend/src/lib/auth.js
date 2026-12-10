// สถานะเข้าสู่ระบบฝั่งเบราว์เซอร์: { token, user_id, username, name } จาก POST /auth/login
// token อายุ 12 ชม. และใช้ไม่ได้เมื่อ backend restart (ถ้าไม่ได้ตั้ง AUTH_SECRET) → client.js จะพาไป /login เอง
const KEY = "wrkt.session";

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(KEY));
    return session?.token ? session : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  // ข้อมูลตั้งค่าที่ค้างอยู่เป็นของบัญชีเดิม ไม่ให้ติดไปบัญชีใหม่
  sessionStorage.removeItem("wrkt.setup");
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem("wrkt.setup");
}
