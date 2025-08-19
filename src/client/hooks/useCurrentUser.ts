import { useQuery } from "@tanstack/react-query";
import { UserRole } from "../../common/interfaces/UserAttributes";

export type CurrentUser = {
    id: number;
    username: string;
    role: UserRole;
    profile_picture: string | null;
};

const fetchMe = async (): Promise<CurrentUser> => {
    const res = await fetch("/api/users/me", { credentials: "include" });
    if (!res.ok) throw new Error("Not authenticated");

    const data = await res.json();

    return {
        id: data.id,
        username: data.username || "User",
        role: data.role === "admin" ? "admin" : "user",
        profile_picture: data.profile_picture || null,
    };
};

export const useCurrentUser = () => {
    return useQuery({
        queryKey: ["me"],
        queryFn: fetchMe,
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes cache
    });
};
