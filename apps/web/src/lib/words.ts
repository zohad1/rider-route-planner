/** Minutes after midnight, as people here write them. */
export const clock = (minutes: number) =>
  new Date(2000, 0, 1, 0, minutes).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const clockAt = (time: number) =>
  new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const minutesNow = (time = Date.now()) => {
  const date = new Date(time);
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
};

export const distance = (metres: number) =>
  metres < 950
    ? `${Math.max(10, Math.round(metres / 10) * 10)} m`
    : `${(metres / 1000).toFixed(metres < 9950 ? 1 : 0)} km`;

export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export const money = (amount: number) => amount.toLocaleString();
export const count = (many: number, one: string, more = `${one}s`) =>
  `${many} ${many === 1 ? one : more}`;

/** The clock of a phone says in which country it is, and so how its numbers begin abroad. */
const CODES: Record<string, string> = {
  'Asia/Karachi': '92',
  'Asia/Kolkata': '91',
  'Asia/Calcutta': '91',
  'Asia/Dhaka': '880',
  'Asia/Colombo': '94',
  'Asia/Kathmandu': '977',
  'Asia/Dubai': '971',
  'Asia/Riyadh': '966',
  'Asia/Jakarta': '62',
  'Asia/Manila': '63',
  'Africa/Lagos': '234',
  'Africa/Nairobi': '254',
  'Africa/Cairo': '20',
  'Africa/Accra': '233',
  'Africa/Johannesburg': '27',
  'Europe/London': '44',
  'Europe/Istanbul': '90',
};

/** A number for WhatsApp, or null if the country is not known. */
export function abroad(
  phone: string,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): string | null {
  if (phone.startsWith('+')) return phone.slice(1);
  if (phone.startsWith('00')) return phone.slice(2);
  const code = CODES[zone];
  return code && phone.startsWith('0') ? code + phone.slice(1) : null;
}

/** Tells a customer that the rider is near. */
export function messageLink(phone: string, seconds: number | null): string {
  const text = encodeURIComponent(
    seconds === null
      ? 'I have a delivery for you today.'
      : `I am on my way with your delivery. I will be there in about ${duration(seconds)}.`,
  );
  const number = abroad(phone);
  return number ? `https://wa.me/${number}?text=${text}` : `sms:${phone}?body=${text}`;
}
