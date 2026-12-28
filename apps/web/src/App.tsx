import { SearchPage } from "./pages/SearchPage";
import { TrashPage } from "./pages/TrashPage";
import { SessionPage } from "./components/DraftPanel";
import { Models } from "./components/Scans";
import { Link, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LibraryPage } from "./pages/LibraryPage";
import { BookPage } from "./pages/BookPage";
import { ChapterPage } from "./pages/ChapterPage";

function NotFoundPage() {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center">
      <h1 className="text-2xl font-semibold text-stone-900">Nie znaleziono strony</h1>
      <p className="mt-2 text-stone-500">Ten adres nie istnieje w My Study.</p>
      <Link
        to="/"
        className="mt-5 inline-block rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
      >
        Wróć do biblioteki
      </Link>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="models" element={<Models />} />
        <Route path="sessions/:id" element={<SessionPage />} />
        <Route index element={<LibraryPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="trash" element={<TrashPage />} />
        <Route path="books/:id" element={<BookPage />} />
        <Route path="chapters/:id" element={<ChapterPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
