import { User } from 'lucide-react';
import { FC } from 'react';

const ProfilePicture: FC<{
    profile_picture: string | null;
    username: string;
    height: number;
    className?: string;
}> = ({ profile_picture, username, height, className }) => {
    if (profile_picture) {
        return (
            <img
                src={profile_picture}
                alt={username}
                className={`w-${height} h-${height} rounded-full ${className || ''}`}
            />
        );
    }

    return (
        <div
            className={`w-${height} h-${height} rounded-full bg-gray-300 flex items-center justify-center ${className || ''}`}
        >
            <User className={`text-gray-600 w-${height / 2} h-${height / 2}`} />
        </div>
    );
};

export default ProfilePicture;
