import { useQuery } from '@tanstack/react-query';
import { SanitizedUserAttributes } from '../../../../common/interfaces/UserAttributes';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { FC, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, User, UserPlus } from 'lucide-react';

interface UserDisplayProps {
    user: SanitizedUserAttributes;
    isExpanded: boolean;
    onToggle: () => void;
}

const UserDisplay: FC<UserDisplayProps> = ({ user, isExpanded, onToggle }) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<string>('0px');

    useEffect(() => {
        if (contentRef.current) {
            setHeight(isExpanded ? `${contentRef.current.scrollHeight}px` : '0px');
        }
    }, [isExpanded]);

    return (
        <div className="card p-0 gap-0 bg-secondary/70">
            <button
                className="flex items-center justify-between w-full hover:cursor-pointer py-3 px-4"
                onClick={onToggle}
            >
                <div className="flex items-center gap-3">
                    {user.profile_picture ? (
                        <img
                            src={user.profile_picture}
                            alt="Profile"
                            className="w-8 h-8 rounded-full"
                        />
                    ) : (
                        <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center">
                            <User className="text-gray-600 w-5 h-5" />
                        </div>
                    )}
                    <span>{user.username}</span>
                    {user.role === 'admin' && (
                        <span className="badge-destructive text-xs">Admin</span>
                    )}
                </div>
                <div
                    className={`transition-transform duration-300 transform ${
                        isExpanded ? 'rotate-180' : 'rotate-0'
                    }`}
                >
                    <ChevronDown />
                </div>
            </button>

            <div
                ref={contentRef}
                style={{
                    maxHeight: height,
                    transition: 'max-height 0.3s ease',
                    overflow: 'hidden',
                }}
                className="px-4"
            >
                <div className="py-4">This is some other content</div>
            </div>
        </div>
    );
};

const UserManagementSection = () => {
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

    const {
        data: users,
        isLoading: usersLoading,
        error: usersError,
    } = useQuery<SanitizedUserAttributes[]>({
        queryKey: ['users'],
        queryFn: async () => {
            const res = await fetch('/api/users', {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                },
                credentials: 'include',
            });
            if (!res.ok) throw new Error('Network response was not ok');
            return res.json();
        },
    });

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 border-border w-full">
                Manage Users
            </h2>

            {usersLoading && <LoadingDisplay />}

            {!usersLoading && (!users || usersError) && (
                <ErrorDisplay error={usersError || 'Unexpected error loading users'} />
            )}

            <div className="flex flex-col gap-3">
                {users &&
                    users.map((user, index) => (
                        <UserDisplay
                            key={user.id}
                            user={user}
                            isExpanded={expandedIndex === index}
                            onToggle={() =>
                                setExpandedIndex(expandedIndex === index ? null : index)
                            }
                        />
                    ))}
            </div>

            <button className="btn mt-3">
                <UserPlus className="w-4 h-4" />
                Add User
            </button>
        </section>
    );
};

export default UserManagementSection;
