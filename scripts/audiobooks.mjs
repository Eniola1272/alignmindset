import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

// Pin recordings (not just works): a different narrator may have different chapter boundaries.
const collections = {"Personal growth":[1968,9814,1730,7359,3442,2902,8925,564],"Work & money":[5295,4655,3700,3582],"Philosophy":[1095,518,7166,3733,368,304,549,13708,419,21236],"Life stories":[959,1143,11745,1123,1706,12757,7967],"Mystery & sci-fi":[4469,2452,901,5618,552,5668,417,426,12161],"Classics":[253,133,628,2591,4934,685,6697,714,4480,6124,90,9930,8870,679,3902],"Family":[56,332,439,3550,448,599,662]};
const titles = {
  "56": "The Secret Garden",
  "90": "The Importance of Being Earnest",
  "133": "Jane Eyre",
  "253": "Pride and Prejudice",
  "304": "On Liberty",
  "332": "The Wonderful Wizard of Oz",
  "368": "The Prince",
  "417": "Dr. Jekyll and Mr. Hyde",
  "419": "Tao Teh King",
  "426": "The Invisible Man",
  "439": "The Wind in the Willows",
  "448": "The Adventures of Tom Sawyer",
  "518": "The Enchiridion",
  "549": "Walden",
  "552": "The War of the Worlds",
  "564": "The Practice of the Presence of God",
  "599": "The Railway Children",
  "628": "Little Women",
  "662": "The Jungle Book",
  "679": "The Age of Innocence",
  "685": "A Christmas Carol",
  "714": "Around the World in Eighty Days",
  "901": "The Hound of the Baskervilles",
  "959": "The Interesting Narrative of the Life of Olaudah Equiano",
  "1095": "Meditations",
  "1123": "Narrative of the Life of Frederick Douglass",
  "1143": "The Autobiography of Benjamin Franklin",
  "1706": "Incidents in the Life of a Slave Girl",
  "1730": "The Power of Concentration",
  "1968": "As a Man Thinketh",
  "2452": "A Study in Scarlet",
  "2591": "Great Expectations",
  "2902": "The Path of Prosperity",
  "3442": "The Game of Life and How to Play It",
  "3550": "Black Beauty",
  "3582": "The Science of Getting Rich",
  "3700": "Acres of Diamonds",
  "3733": "Nicomachean Ethics",
  "3902": "The Awakening",
  "4469": "The Adventures of Sherlock Holmes",
  "4480": "The Call of the Wild",
  "4655": "The Art of Public Speaking",
  "4934": "A Tale of Two Cities",
  "5295": "The Art of Money Getting",
  "5618": "The Time Machine",
  "5668": "Frankenstein",
  "6124": "The Picture of Dorian Gray",
  "6697": "The Count of Monte Cristo",
  "7166": "The Republic",
  "7359": "Character Building",
  "7967": "Wonderful Adventures of Mrs. Seacole in Many Lands",
  "8870": "Three Men in a Boat",
  "8925": "Eight Pillars of Prosperity",
  "9814": "How to Live on 24 Hours a Day",
  "9930": "The Autobiography of an Ex-Colored Man",
  "11745": "Up from Slavery",
  "12161": "Flatland",
  "12757": "The History of Mary Prince",
  "13708": "The Prophet",
  "21236": "A Room of One's Own"
};

function archive(link) {
  const url = new URL(link);
  assert(["www.archive.org","archive.org"].includes(url.hostname) && url.pathname.startsWith("/download/"));
  return "https://archive.org" + url.pathname;
}

async function request(url) {
  const result = await fetch(url, {signal:AbortSignal.timeout(30000)});
  if (!result.ok) throw new Error(url + ": " + result.status);
  return result;
}

export async function generate(source) {
  const catalog = [];
  const chapters = {};
  await mkdir("public/images/audiobooks", {recursive:true});
  for (const [genre, ids] of Object.entries(collections)) {
    for (const number of ids) {
      const {book, image} = await source(number);
      const id = "lv-" + number;
      assert(Number(book.id) === number && book.language === "English" && book.sections.length);
      assert(book.url_librivox.startsWith("https://librivox.org/"));
      const tracks = book.sections.map(s => ({
        title:s.title.trim().replace(/\s+/g," ").replace(/^\d+ - /,""),
        duration:Number(s.playtime), url:archive(s.listen_url)
      }));
      assert(tracks.every(t => t.title && t.duration > 0 && t.url.endsWith(".mp3")));
      assert.equal(new Set(tracks.map(t => t.url)).size,tracks.length);
      const duration = tracks.reduce((sum,t) => sum + t.duration,0);
      assert(Math.abs(duration - book.totaltimesecs) < 60);
      const readers = new Set(book.sections.flatMap(s => s.readers.map(r => r.display_name)));
      const text = number === 959 ? "15399" : book.url_text_source.match(/gutenberg\.org\/(?:ebooks|etext)\/(\d+)/)?.[1];
      const cover = "/images/audiobooks/" + id + ".jpg";
      assert.equal(image.readUInt16BE(0), 0xffd8);
      await writeFile("public" + cover,image);
      catalog.push({id,title:titles[number],genre,cover,duration,
        author:book.authors.map(a => (a.first_name+" "+a.last_name).trim()).join(" & "),
        narrator:readers.size === 1 ? [...readers][0] : "Multiple narrators",
        source:book.url_librivox, text:text ? "https://www.gutenberg.org/ebooks/"+text : null,
        pages:tracks.length, kind:"audio"});
      chapters[id] = tracks;
    }
  }
  await writeFile("lib/reader/audiobooks.json",JSON.stringify(catalog,null,2)+"\n");
  await writeFile("lib/reader/tracks.json",JSON.stringify(chapters,null,2)+"\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  await generate(async id => {
    await delay(1200);
    const result = await request("https://librivox.org/api/feed/audiobooks/?extended=1&coverart=1&format=json&id="+id);
    const [book] = (await result.json()).books;
    const cover = await request(archive(book.coverart_jpg));
    return {book,image:Buffer.from(await cover.arrayBuffer())};
  });
}
