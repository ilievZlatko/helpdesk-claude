/**
 * The sign-in page's wallpaper, in the spirit of a macOS desktop: a calm
 * haze of large, very soft colour fields (blue, lavender and a touch of
 * peach in light mode; deep blue and violet in dark) that drift slowly
 * (paused when the user prefers reduced motion).
 */
export function LoginBackground() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0 bg-[#eef1f8] dark:bg-[#05060a]" />
      <div className="absolute -top-[30vmax] -left-[20vmax] size-[70vmax] rounded-full bg-[radial-gradient(closest-side,#9cc4ff,transparent)] opacity-80 motion-safe:animate-drift dark:bg-[radial-gradient(closest-side,#1d3f8f,transparent)] dark:opacity-70" />
      <div className="absolute -top-[10vmax] -right-[25vmax] size-[65vmax] rounded-full bg-[radial-gradient(closest-side,#cdbdff,transparent)] opacity-75 motion-safe:animate-drift motion-safe:[animation-delay:-8s] dark:bg-[radial-gradient(closest-side,#3b2475,transparent)] dark:opacity-70" />
      <div className="absolute -bottom-[35vmax] left-[10vmax] size-[70vmax] rounded-full bg-[radial-gradient(closest-side,#ffd6e3,transparent)] opacity-60 motion-safe:animate-drift motion-safe:[animation-delay:-16s] dark:bg-[radial-gradient(closest-side,#0e4a5c,transparent)] dark:opacity-60" />
    </div>
  );
}
