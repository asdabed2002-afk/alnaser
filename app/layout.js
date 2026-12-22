import './globals.css';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
const font = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600'] });
export const metadata = { title: 'لجنة النصر الغربي - اكتد — النظام الإداري' };
export default function RootLayout({ children }) {
  return (<html lang="ar" dir="rtl"><body className={font.className}>{children}</body></html>);
}
