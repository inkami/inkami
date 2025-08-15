import { BrowserRouter, Route, Routes } from "react-router";
import ReactDOM from "react-dom/client";
import Main from "./components/pages/Main/Main";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";
import MangaPage from "./components/pages/Manga/MangaPage";
import Reader from "./components/pages/Reader/Reader";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <QueryClientProvider client={queryClient}>
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Main />} />
                <Route path="/manga/:mangaid" element={<MangaPage />} />
                <Route path="/reader/:chapterid" element={<Reader />} />
            </Routes>
        </BrowserRouter>
    </QueryClientProvider>
);
