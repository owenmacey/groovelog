import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

/** A song's title with a play button. The title is part of the button, so there's plenty to tap. */
export function SongButton({
  title,
  isPlaying,
  isOpen,
  onPress,
  titleClassName = "text-text-primary",
  className,
}: {
  title: string;
  isPlaying: boolean;
  /** It's the song in the player, playing or not. */
  isOpen: boolean;
  /** Plays the song's preview, or pauses it. Left out when Spotify doesn't have the song, which leaves only the title. */
  onPress: (() => void) | undefined;
  titleClassName?: string;
  className?: string;
}) {
  if (!onPress)
    return (
      <span className={cn("flex min-h-12 w-full min-w-0 items-center pl-3", className)}>
        <span className={cn("min-w-0 break-words py-2 text-[15px] leading-snug", titleClassName)}>{title}</span>
      </span>
    );
  const Icon = isPlaying ? Pause : Play;
  return (
    <button
      type="button"
      aria-label={`${isPlaying ? "Pause" : "Play"} a preview of ${title}`}
      onClick={onPress}
      className={cn(
        "flex min-h-12 w-full min-w-0 touch-manipulation items-center rounded-sm text-left transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold",
        isOpen ? "text-text-primary" : "text-text-secondary",
        className
      )}
    >
      <span className="inline-flex w-11 shrink-0 justify-center sm:w-10">
        <Icon className="h-5 w-5 fill-current sm:h-4 sm:w-4" aria-hidden />
      </span>
      <span className={cn("min-w-0 break-words py-2 text-[15px] leading-snug", titleClassName)}>{title}</span>
    </button>
  );
}
