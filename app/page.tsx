'use client';

import { useRouter } from 'next/navigation';

export default function Home() {
  const router = useRouter();

  const createRoom = () => {
    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    try { localStorage.setItem('hostRoom', newRoomId); } catch { }
    // Navigate to the room URL
    router.push(`/${newRoomId}`);
  };

  const joinRoom = (id: string) => {
    const roomId = id.toUpperCase();
    router.push(`/${roomId}`);
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8">
        <header className="text-center mb-12">
          <h1 className="text-5xl font-bold text-gray-800 dark:text-white mb-2">
            QuickShare
          </h1>
          <p className="text-gray-600 dark:text-gray-300 text-lg">
            Peer-to-peer file sharing • No uploads • Direct connection
          </p>
        </header>

        <div className="max-w-md mx-auto">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 space-y-6">
            <div>
              <button
                onClick={createRoom}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-4 px-6 rounded-xl transition-colors duration-200 shadow-lg hover:shadow-xl"
              >
                Create New Room
              </button>
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center mt-2">
                Share the room code with others
              </p>
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300 dark:border-gray-600"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white dark:bg-gray-800 text-gray-500">
                  or
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Join existing room
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter room code"
                  className="flex-1 px-4 py-3 border border-gray-300 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent dark:bg-gray-700 dark:text-white uppercase"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && e.currentTarget.value) {
                      joinRoom(e.currentTarget.value);
                    }
                  }}
                  onChange={(e) => {
                    e.currentTarget.value = e.currentTarget.value.toUpperCase();
                  }}
                />
                <button
                  onClick={(e) => {
                    const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                    if (input.value) joinRoom(input.value);
                  }}
                  className="bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-800 dark:text-white font-semibold py-3 px-6 rounded-xl transition-colors duration-200"
                >
                  Join
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 bg-blue-50 dark:bg-gray-700 rounded-xl p-6 border border-blue-200 dark:border-gray-600">
            <h3 className="font-semibold text-gray-800 dark:text-white mb-2 flex items-center gap-2">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
              How it works
            </h3>
            <ul className="text-sm text-gray-600 dark:text-gray-300 space-y-1">
              <li>• Files are transferred directly between browsers</li>
              <li>• No files are uploaded to any server</li>
              <li>• Connection is encrypted and secure</li>
              <li>• Both users must be online simultaneously</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
