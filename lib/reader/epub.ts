import { BlobReader, ZipReader, type FileEntry } from "@zip.js/zip.js";
import {
  arrayBufferFileAccessors, createArchiveFromEntries, getArchiveFileRecordByUri,
  readArchiveOpf, readRecordAsText, resolveArchiveReadingOrder, resolveArchiveToc,
  toContainerUri, type Archive, type ArchiveTocItem
} from "@prose-reader/archive-reader";
import { generate } from "@prose-reader/cfi";
import { sentences, type Anchor, type Place } from "./model";

class BookError extends Error {}
const mb = 1024 * 1024;

async function indexArchive(zip:ZipReader<Blob>) {
  const files:FileEntry[] = [];
  let expanded = 0;
  for await (const entry of zip.getEntriesGenerator()) {
    if (entry.directory) continue;
    expanded += entry.uncompressedSize;
    if (files.length >= 5000 || expanded > 200*mb || entry.uncompressedSize > 20*mb) {
      throw new BookError("This EPUB is too large to unpack safely on this device.");
    }
    if (entry.encrypted || entry.filename.toLowerCase()==="meta-inf/encryption.xml") {
      throw new BookError("This EPUB contains protected resources. Choose an unencrypted edition.");
    }
    files.push(entry);
  }
  const archive = createArchiveFromEntries(files, entry=>({
    uri:entry.filename, dir:false, size:entry.uncompressedSize,
    ...arrayBufferFileAccessors(()=>entry.arrayBuffer())
  }),{close:()=>zip.close()});
  const mime = getArchiveFileRecordByUri(archive,"mimetype");
  if (!mime || mime.size>64 || (await readRecordAsText(mime)).trim()!=="application/epub+zip" ||
    !archive.recordsByUri.has("META-INF/container.xml")) throw new BookError("Choose a valid EPUB file.");
  return archive;
}

export type Section = {uri:string; spine:number; title:string; weight:number; before:number};
export type Topic = {page:number; title:string; fragment?:string};
export type Epub = Awaited<ReturnType<typeof openEpub>>;

export async function openEpub(file:Blob) {
  const zip = new ZipReader(new BlobReader(file),{useWebWorkers:false});
  try {
    const archive = await indexArchive(zip);
    const parsed = await readArchiveOpf(archive);
    if (!parsed?.opf.spineRows.length) throw new BookError("This EPUB has no reading order.");
    const {opf,basePath} = parsed;
    const order = await resolveArchiveReadingOrder(archive,{opf:parsed});
    if (opf.renditionLayoutMeta==="pre-paginated" || order.some(item=>item.renditionLayout==="pre-paginated")) {
      throw new BookError("Fixed-layout EPUBs aren't supported. Choose a reflowable EPUB or PDF.");
    }
    const sections:Section[] = [];
    let total = 0;
    for (const [spine,item] of order.entries()) {
      if (!["application/xhtml+xml","text/html"].includes(item.mediaType ?? "")) continue;
      const record = getArchiveFileRecordByUri(archive,item.uri);
      if (!record) throw new BookError("This EPUB is missing a chapter. Try another copy.");
      if (record.size > 4*mb) throw new BookError("A chapter in this EPUB is too large to open.");
      const weight = Math.max(1,record.size);
      sections.push({uri:item.uri,spine,title:"",weight,before:total});
      total += weight;
    }
    if (!sections.length) throw new BookError("This EPUB has no readable chapters.");
    const toc:Topic[] = [];
    const pages = new Map(sections.map((section,index)=>[section.uri,index]));
    function walk(items:ArchiveTocItem[]) {
      for (const item of items) {
        const page = pages.get(toContainerUri(item.containerHref,""));
        if (page !== undefined && item.title) {
          const fragment = item.containerHref.split("#")[1];
          toc.push({title:item.title,page,fragment:fragment && decodeURIComponent(fragment)});
          sections[page].title ||= item.title;
        }
        walk(item.contents);
      }
    }
    const nav = await resolveArchiveToc(archive,{opf:parsed}).catch(()=>undefined);
    if (nav) walk(nav);
    for (const [page,section] of sections.entries()) {
      if (!section.title) {
        section.title = "Section "+(page+1);
        toc.push({page,title:section.title});
      }
    }
    toc.sort((a,b)=>a.page-b.page);
    return {
      title:opf.titles[0]?.value, author:opf.creators.join(", "), toc, sections,
      cover:()=>coverImage(archive,opf.coverHref && toContainerUri(opf.coverHref,basePath),opf.titles[0]?.value),
      progress:(page:number,sentence:number,count:number)=>{
        const part = sections[page];
        return Math.min(99,Math.floor(100*(part.before+part.weight*sentence/Math.max(1,count))/total));
      },
      read:(page:number)=>chapter(archive,sections[page]),
      close:archive.close
    };
  } catch (error) {
    await zip.close();
    throw error instanceof BookError ? error : new BookError("Could not open this EPUB. Check the file or try another edition.");
  }
}

// Only render raster bytes from this archive. Never attach publisher DOM, CSS or URLs to the page.
async function raster(archive:Archive,uri:string) {
  const record = getArchiveFileRecordByUri(archive,uri);
  if (!record || !/\.(png|jpe?g|webp|gif)$/i.test(uri)) return;
  const blob = await record.blob();
  const bytes = new Uint8Array(await blob.slice(0,12).arrayBuffer());
  const type = bytes[0]===255 && bytes[1]===216 ? "jpeg" : bytes[0]===137 && bytes[1]===80 ? "png" :
    bytes[0]===71 && bytes[1]===73 ? "gif" : bytes[0]===82 && bytes[8]===87 ? "webp" : null;
  if (type) return blob.slice(0,blob.size,"image/"+type);
}

async function coverImage(archive:Archive,uri?:string,title?:string) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 480;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#103f36";
  ctx.fillRect(0,0,320,480);
  const blob = uri && await raster(archive,uri);
  const image = blob && await createImageBitmap(blob).catch(()=>null);
  if (image) {
    ctx.drawImage(image,0,0,320,480);
    image.close();
  } else {
    ctx.fillStyle = "#ffda77";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("EPUB",26,55);
    ctx.fillRect(26,78,56,3);
    ctx.fillStyle = "#ffffff";
    ctx.font = "32px Georgia";
    const lines = (title || "Personal book").match(/.{1,16}(?:\s+|$)|\S+/gu) ?? [];
    lines.slice(0,7).forEach((line,i)=>ctx.fillText(line.trim(),26,148+42*i,268));
  }
  return canvas.toDataURL("image/jpeg",0.82);
}

type Block = {parts:string[]; heading?:boolean; image?:Blob; alt?:string};
export type Chapter = Awaited<ReturnType<typeof chapter>>;

async function chapter(archive:Archive, section:Section) {
  const source = await readRecordAsText(getArchiveFileRecordByUri(archive,section.uri)!);
  const doc = new DOMParser().parseFromString(source,"application/xhtml+xml");
  const body = doc.querySelector("body");
  if (!body || doc.querySelector("parsererror")) throw new BookError("This chapter contains invalid XHTML.");
  const blocks:Block[] = [];
  const anchors:Anchor[] = [];
  const targets = new Map<string,number>();
  const folder = section.uri.split("/").slice(0,-1).join("/");
  const images = new Map<string,Promise<Blob | undefined>>();
  let pending:Text[] = [];
  let heading = false;
  function flush() {
    const nodes = pending;
    pending = [];
    const raw = nodes.map(n=>n.data).join("");
    const parts = sentences(raw.replace(/\s+/g," ").trim());
    if (!parts.length) return;
    // Map normalized speech chunks back to offsets in the original XHTML text nodes.
    let offset = 0, node = 0, start = 0;
    for (const part of parts) {
      while (/\s/.test(raw.charAt(offset))) offset++;
      while (node+1<nodes.length && start+nodes[node].length<=offset) start+=nodes[node++].length;
      const cfi = generate({node:nodes[node],offset:offset-start,spineIndex:section.spine});
      const quote = part.slice(0,32).replace(/[\uD800-\uDBFF]$/,"");
      anchors.push({cfi:cfi.length<=512 ? cfi : "",quote});
      for (let i=0;i<part.length;i++) {
        if (part[i]===" ") while (/\s/.test(raw.charAt(offset))) offset++;
        else offset++;
      }
    }
    blocks.push({parts,heading});
  }
  async function visit(el:Element,depth:number) {
    if (depth>100) throw new BookError("This EPUB chapter is too complex.");
    const tag = el.localName.toLowerCase();
    if (["script","style","template","noscript","object","iframe","audio","video"].includes(tag) ||
        el.hasAttribute("hidden") || el.getAttribute("aria-hidden")==="true") return;
    const boundary = /^(h[1-6]|p|div|section|article|li|blockquote|br|hr|pre|tr|td|figcaption|img|image)$/.test(tag);
    if (boundary) flush();
    if (el.id) targets.set(el.id,anchors.length);
    if (tag==="img" || tag==="image") {
      const ref = el.getAttribute("src") || el.getAttribute("href") || el.getAttribute("xlink:href");
      if (ref && images.size<80) {
        const uri = toContainerUri(ref,folder);
        if (!images.has(uri)) images.set(uri,raster(archive,uri));
        const image = await images.get(uri);
        if (image) blocks.push({image,alt:el.getAttribute("alt") ?? "",parts:[]});
      }
      return;
    }
    const previous = heading;
    heading ||= /^h[1-6]$/.test(tag);
    for (const child of el.childNodes) {
      if (child.nodeType===Node.TEXT_NODE) pending.push(child as Text);
      else if (child.nodeType===Node.ELEMENT_NODE) await visit(child as Element,depth+1);
    }
    if (boundary) flush();
    heading = previous;
  }
  await visit(body,0);
  flush();
  return {blocks,anchors,targets,locate:(place:Place)=>locate(anchors,place)};
}

export function locate(anchors:Anchor[],place:Place) {
  const {sentence,anchor} = place;
  if (anchor && anchors[sentence]?.cfi !== anchor.cfi) {
    const index = anchor.cfi ? anchors.findIndex(a=>a.cfi===anchor.cfi) : -1;
    if (index>=0) return index;
    const match = anchors.findIndex(a=>a.quote===anchor.quote);
    if (match>=0) return match;
  }
  return Math.min(sentence,Math.max(0,anchors.length-1));
}
