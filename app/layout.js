import './globals.css';
import { IBM_Plex_Sans_Arabic, Cairo } from 'next/font/google';
const font = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600'] });
const head = Cairo({ subsets: ['arabic'], weight: ['600', '700'], variable: '--f-head' });
export const metadata = { title: 'منطقة غرب النصر — النظام الإداري' };
export default function RootLayout({ children }) {
  return (<html lang="ar" dir="rtl"><body className={`${font.className} ${head.variable}`}>{children}</body></html>);
}
