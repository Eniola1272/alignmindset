import { seedArticles } from "@/lib/articles";
import { askForHelpBook } from "@/lib/book-bundle";
import type { Book } from "./model";

export function catalog(owned: boolean): Book[] {
  const books: Book[] = seedArticles.map((article, artwork) => ({
    id: article.slug, title: article.title, author: article.author,
    artwork, kind: "essay", pages: 1,
    paragraphs: article.body.flatMap(block => "content" in block ? [block.content] : [])
  }));
  if (owned) books.unshift({
    id: askForHelpBook.slug, title: askForHelpBook.title, author: "Eniola Aderounmu",
    cover: askForHelpBook.coverImage, kind: "purchase", pages: 0
  });
  return books;
}
