import { BrowserRouter, Route, Routes } from "react-router";
import ReactDOM from "react-dom/client";
import Main from "./components/pages/Main/Main";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "./index.css";

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <QueryClientProvider client={queryClient}>
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Main />} />
            </Routes>
        </BrowserRouter>
    </QueryClientProvider>
);
