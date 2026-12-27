// Source assets accept these suffixes case-insensitively. Generated document
// and executable output keys remain exact lowercase; do not opt any new
// source file type into publication or alter URL/path matching.
const sourceTypes={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon','.pdf':'application/pdf','.txt':'text/plain'};
const generatedTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.xml':'application/xml','.js':'text/javascript; charset=utf-8'};
export const contentType=extension=>generatedTypes[extension]??sourceTypes[extension.toLowerCase()]??'application/octet-stream';
