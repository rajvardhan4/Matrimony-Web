'use client';
import { useEffect } from 'react';
import { Logo } from '../ui/icons.tsx';
export default function Oops({ error }: { error: Error & { digest?: string } }) { useEffect(() => { console.error(error); }, [error]); return <div className="host"><div className="dv"><div className="scr"><main id="main" className="pg"><div className="empty"><Logo s={56} /><h1>Something went wrong</h1><p>Please try again in a minute.<br /><span lang="hi">कुछ गड़बड़ हो गई। कृपया एक मिनट बाद फिर कोशिश करें।</span></p><button type="button" className="btn pri big" onClick={() => location.reload()}>Try again · फिर कोशिश करें</button></div></main></div></div></div>; }
