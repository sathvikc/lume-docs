// Development-only response decoration. Nothing here is emitted by build().
export const revisionHeader='X-Lume-Preview-Revision';

export function refreshPage(data,revision){
    if(!/^[0-9a-f-]{36}$/.test(revision))return data;
    const html=data.toString('utf8');
    // Search, redirects, errors and trusted-demo parents have deliberately
    // restrictive CSP. Do not relax it or touch their HTML. Only inject into
    // the generator's ordinary reading document, at its fixed closing tag.
    const closing='</body>\n</html>';
    if(!html.includes('<article')||/<meta\s+http-equiv="content-security-policy"/i.test(html)||!html.endsWith(closing))return data;
    const script='<script data-lume-preview-refresh>(()=>{\n'+
        'const revision='+JSON.stringify(revision)+';\n'+
        'async function poll(){\n'+
        '  const controller=new AbortController();\n'+
        '  const timeout=setTimeout(()=>controller.abort(),5000);\n'+
        '  try {\n'+
        '    const response=await fetch(location.href,{method:"HEAD",cache:"no-store",credentials:"omit",mode:"same-origin",redirect:"error",signal:controller.signal});\n'+
        '    const latest=response.headers.get("'+revisionHeader+'");\n'+
        '    if(latest&&latest!==revision&&(response.ok||response.status===404)){location.reload();return;}\n'+
        '  } catch {} finally {clearTimeout(timeout);}\n'+
        '  setTimeout(poll,500);\n'+
        '}\nsetTimeout(poll,500);\n})();</script>\n';
    return html.slice(0,-closing.length)+script+closing;
}
