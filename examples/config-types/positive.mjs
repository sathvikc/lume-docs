// @ts-check
import {defineConfig} from 'lume-docs';
/** @satisfies {import('lume-docs').Config} */
const config = { title:'Plain JS',search:'body',theme:{pageLinks({file,route,title}){return [{text:file+' '+title,href:route}]}} };
export default defineConfig(config);
