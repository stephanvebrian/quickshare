'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { FileShare } from '@/components/FileShare';
import { ConnectionStatus } from '@/components/ConnectionStatus';
import { QRCodeDisplay } from '@/components/QRCodeDisplay';

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const roomId = (params.roomId as string)?.toUpperCase();

  const [isConnected, setIsConnected] = useState(false);
  const [peerId, setPeerId] = useState<string>('');
  const [peers, setPeers] = useState<string[]>([]);
  const [isPeerListExpanded, setIsPeerListExpanded] = useState(false);
  const [isShareRoomExpanded, setIsShareRoomExpanded] = useState(false);

  useEffect(() => {
    // Generate a unique peer ID
    setPeerId(Math.random().toString(36).substring(7));
  }, [roomId]); if (!roomId) {
    return null;
  }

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

        <div className="max-w-4xl mx-auto">
          <ConnectionStatus
            roomId={roomId}
            isHost={false}
            isConnected={isConnected}
            onLeave={() => {
              try {
                const hostRoom = localStorage.getItem('hostRoom');
                if (hostRoom && hostRoom.toUpperCase() === roomId) {
                  localStorage.removeItem('hostRoom');
                }
              } catch { }
              router.push('/');
            }}
          />

          {peers.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg mb-6 overflow-hidden">
              <button
                onClick={() => setIsPeerListExpanded(!isPeerListExpanded)}
                className="w-full p-6 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                <h2 className="text-xl font-semibold text-gray-800 dark:text-white">
                  Peers in Room ({peers.length})
                </h2>
                <svg
                  className={`w-6 h-6 text-gray-600 dark:text-gray-300 transition-transform ${isPeerListExpanded ? 'rotate-180' : ''
                    }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>

              {isPeerListExpanded && (
                <div className="px-6 pb-6 space-y-2">
                  {peers.map((peer) => (
                    <div
                      key={peer}
                      className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                    >
                      <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                      <span className="font-mono text-sm text-gray-700 dark:text-gray-300">
                        {peer}
                      </span>
                      {peer === peerId && (
                        <span className="ml-auto text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 rounded">
                          You
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <QRCodeDisplay
            roomId={roomId}
            isExpanded={isShareRoomExpanded}
            onToggle={() => setIsShareRoomExpanded(!isShareRoomExpanded)}
          />

          <FileShare
            roomId={roomId}
            peerId={peerId}
            onConnectionChange={setIsConnected}
            onPeerListChange={setPeers}
          />
        </div>
      </div>
    </div>
  );
}
