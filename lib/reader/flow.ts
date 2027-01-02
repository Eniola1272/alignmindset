import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Chapter, Epub } from "./epub";
import { sentences, type Book } from "./model";

export type ReadingPage = { groups: string[][]; chapter?: Chapter };

// PDFs often split a word or punctuation across text runs and hard-wrap every line.
export function reflow(items: {str:string; hasEOL?:boolean}[], page:number) {
  const lines = items.map(item=>item.str + (item.hasEOL ? "\n" : "")).join(" ")
    .replace(/\u00ad\s*\n\s*/gu,"")
    .replace(/-\s*\n\s*(?=[a-z])/g,"")
    .split("\n").map(line=>line.trim()).filter(Boolean);
  return lines.filter((line,i)=> !(lines.length>1 && (i===0 || i===lines.length-1) &&
    line.replace(/^page\s+/i,"") === String(page+1)))
    .join("\n").split(/(?<=[.!?]["'\u2019\u201d]?)\n/)
    .map(line=>cleanText(line.replace(/\n/g," "))).filter(Boolean);
}

export function cleanText(text:string) {
  return text.replace(/\u00ad/g,"").replace(/\s+/g," ")
    .replace(/ +([,.;:!?%\u2019\u201d)])/g,"$1")
    .replace(/([(\u201c\u2018]) +/g,"$1")
    .replace(/(\w)\s*(['\u2019])\s*(s|d|ll|re|ve|m|t)\b/gi,"$1$2$3").trim();
}

export function pauseAfter(text:string, paragraph:boolean, rate:number) {
  const ending = text.replace(/["'\u2019\u201d)\]]+$/g, "");
  const delay = /[!?\u2026]$|\.\.\.$/.test(ending) ? 190 : ending.endsWith(".") ? 120 :
    /[;:]$/.test(ending) ? 90 : ending.endsWith(",") ? 55 : 0;
  return Math.round((delay + (paragraph ? 110 : 0))/rate);
}

// Share in-flight reads between the virtual viewport and narration. Retain only
// a small working set: EPUB chapters can contain large embedded illustrations.
export function pageSource(book:Book, doc?:PDFDocumentProxy, epub?:Epub) {
  async function read(index:number):Promise<ReadingPage> {
    if (epub) {
      const chapter = await epub.read(index);
      return {chapter, groups:chapter.blocks.map(block=>block.parts)};
    }
    let paragraphs = book.paragraphs ?? [];
    if (doc) {
      const page = await doc.getPage(index+1);
      const content = await page.getTextContent();
      paragraphs = reflow(content.items.filter(item=>"str" in item),index);
    }
    return {groups:paragraphs.map(sentences).filter(group=>group.length)};
  }
  const cache = new Map<number,Promise<ReadingPage>>();
  return (index:number) => {
    const result = cache.get(index) ?? read(index);
    cache.delete(index);
    cache.set(index,result);
    if (cache.size>12) cache.delete(cache.keys().next().value!);
    return result;
  };
}
