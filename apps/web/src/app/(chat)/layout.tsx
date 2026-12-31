import React from "react";
import { redirect } from "next/navigation";
import { AIChatProvider } from "@/context/ai-chat-context";
import { ApiKeysProvider } from "@/context/api-keys-context";
import { AssetProvider } from "@/context/asset-context";
import { AttachmentRegistryProvider } from "@/context/attachment-registry-context";
import { AudioGenProvider } from "@/context/audio-gen-context";
import { ChatWebSocketProvider } from "@/context/chat-ws-context";
import { ChessProvider } from "@/context/chess-context";
import { ConversationIdProvider } from "@/context/conversation-id-context";
import { ConversationHydrationProvider } from "@/context/convo-hydration-context";
import { ImageGenProvider } from "@/context/image-gen-context";
import { ModelSelectionProvider } from "@/context/model-selection-context";
import { PlaybackProvider } from "@/context/playback-context";
import { SettingsDrawerProvider } from "@/context/settings-drawer-context";
import { STTProvider } from "@/context/stt-context";
import { TTSProvider } from "@/context/tts-context";
import { VideoGenProvider } from "@/context/video-gen-context";
import { ChessPlacementProvider } from "@/ui/chess/placement";
import { ChessToasts } from "@/ui/chess/toasts";
import { ChessWidgetHost } from "@/ui/chess/widget";
import { NavigationSync } from "@/ui/navigation-sync";
import { getSession } from "@/utils/auth";

export default async function AuthedLayout({
  children,
  modal
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  const session = await getSession();
  if (!session?.user) redirect("/auth/login");
  return (
    <ChatWebSocketProvider user={session.user}>
      <ConversationIdProvider>
        <ModelSelectionProvider>
          <ApiKeysProvider>
            <SettingsDrawerProvider>
              <AssetProvider userId={session.user.id}>
                <STTProvider userId={session.user.id}>
                  <AudioGenProvider>
                    <ImageGenProvider>
                      <VideoGenProvider>
                        <TTSProvider>
                          <ConversationHydrationProvider
                            userId={session.user.id}>
                            <AttachmentRegistryProvider>
                              <NavigationSync />
                              <AIChatProvider userId={session.user.id}>
                                <PlaybackProvider>
                                  <ChessProvider>
                                    <ChessPlacementProvider>
                                      {children}
                                      {modal}
                                      <ChessToasts />
                                      <ChessWidgetHost />
                                    </ChessPlacementProvider>
                                  </ChessProvider>
                                </PlaybackProvider>
                              </AIChatProvider>
                            </AttachmentRegistryProvider>
                          </ConversationHydrationProvider>
                        </TTSProvider>
                      </VideoGenProvider>
                    </ImageGenProvider>
                  </AudioGenProvider>
                </STTProvider>
              </AssetProvider>
            </SettingsDrawerProvider>
          </ApiKeysProvider>
        </ModelSelectionProvider>
      </ConversationIdProvider>
    </ChatWebSocketProvider>
  );
}
