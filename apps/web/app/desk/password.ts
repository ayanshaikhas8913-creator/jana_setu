// Exactly 64 symbols, so each six-bit index has the same probability.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@'
export function generateStaffPassword(){
  let value:string
  do{
    value=Array.from(crypto.getRandomValues(new Uint8Array(24)),byte=>alphabet[byte&63]).join('')
  }while(!/[A-Z]/.test(value)||!/[a-z]/.test(value)||!/[0-9]/.test(value)||!/[!@]/.test(value))
  return value
}
