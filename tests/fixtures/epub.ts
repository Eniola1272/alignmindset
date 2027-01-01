import { BlobWriter, TextReader, Uint8ArrayReader, ZipWriter } from "@zip.js/zip.js";

export async function sampleEpub(layout = "reflowable", image?:Uint8Array) {
  const zip = new ZipWriter(new BlobWriter(),{useWebWorkers:false});
  const add = (uri:string,xml:string)=>zip.add(uri,new TextReader(xml));
  await zip.add("mimetype",new TextReader("application/epub+zip"),{level:0});
  await add("META-INF/container.xml",`<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
    <rootfiles><rootfile full-path="Book/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
  </container>`);
  await add("Book/package.opf",`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:identifier id="uid">sample-book</dc:identifier><dc:language>en</dc:language>
      <dc:title>The Quiet Practice</dc:title><dc:creator>Ada Williams</dc:creator>
      <meta property="rendition:layout">${layout}</meta>
    </metadata>
    <manifest>
      <item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>
      <item id="second" href="text/two.xhtml" media-type="application/xhtml+xml"/>
      <item id="first" href="text/one.xhtml" media-type="application/xhtml+xml"/>
      ${image ? '<item id="picture" href="picture.jpg" media-type="image/jpeg" properties="cover-image"/>' : ""}
    </manifest>
    <spine><itemref idref="first"/><itemref idref="second"/></spine>
  </package>`);
  const html = (body:string)=>`<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
    <head><title>Sample</title></head><body>${body}</body></html>`;
  await add("Book/nav.xhtml",html(`<nav epub:type="toc"><ol>
    <li><a href="text/one.xhtml">A small beginning</a></li>
    <li><a href="text/two.xhtml">In good company</a></li>
    <li><a href="text/two.xhtml#practice">Your turn</a></li>
  </ol></nav>`));
  if (image) await zip.add("Book/picture.jpg",new Uint8ArrayReader(image));
  await add("Book/text/one.xhtml",html(`<h1>A small beginning</h1>
    <p>My first reading desk was the kitchen table. Each morning I sat down for ten minutes.</p>
    ${image ? '<img src="../picture.jpg" alt="A reading group"/>' : ""}
    <img src="https://example.invalid/track.jpg"/><script>window.unwanted = true;</script>
    <p>I kept the book beside the kettle.</p>`));
  await add("Book/text/two.xhtml",html(`<h1>In good company</h1>
    <p>After a week, my sister joined me. She brought a book of her own.</p>
    <h2 id="practice">Your turn</h2><p>Choose a place to read. Leave a <em>book</em> there tonight.</p>`));
  return zip.close();
}
