import Header from "../layout/Header";
import { useQuery } from "@tanstack/react-query";

function App() {
    const { data, isLoading, error } = useQuery({
        queryKey: ["mangas"],
        queryFn: async () => {
            const res = await fetch("/api/mangas");
            if (!res.ok) throw new Error("Network response was not ok");
            return res.json();
        },
    });

    if (isLoading) return <div>Loading...</div>;
    if (error) return <div>Error loading mangas</div>;

    return (
        <>
            <Header />
            <main>
                {data.map(
                    (manga: {
                        id: string;
                        title: string;
                        cover: string | null;
                        desciption: string | null;
                    }) => (
                        <div key={manga.id}>
                            {manga.cover && (
                                <img
                                    src={manga.cover}
                                    alt={manga.title}
                                    style={{ width: "100px", height: "150px" }}
                                />
                            )}
                            <h2>{manga.title}</h2>
                        </div>
                    )
                )}
            </main>
        </>
    );
}

export default App;
