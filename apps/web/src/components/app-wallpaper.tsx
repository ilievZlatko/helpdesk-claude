/**
 * The signed-in app's backdrop: the grouped background with a few large,
 * very soft colour fields, fixed behind everything. It gives the Liquid
 * Glass sidebar and toolbar something to tint and blur, while staying calm
 * enough that solid content cards read cleanly on top.
 */
export function AppWallpaper() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
    >
      <div className="absolute -top-[35vmax] -left-[25vmax] size-[75vmax] rounded-full bg-[radial-gradient(closest-side,#a9c9ff,transparent)] opacity-45 dark:bg-[radial-gradient(closest-side,#173a86,transparent)] dark:opacity-55" />
      <div className="absolute -top-[20vmax] -right-[30vmax] size-[70vmax] rounded-full bg-[radial-gradient(closest-side,#d7cbff,transparent)] opacity-40 dark:bg-[radial-gradient(closest-side,#33206b,transparent)] dark:opacity-50" />
      <div className="absolute -bottom-[40vmax] left-[15vmax] size-[75vmax] rounded-full bg-[radial-gradient(closest-side,#ffd9e6,transparent)] opacity-35 dark:bg-[radial-gradient(closest-side,#0c4150,transparent)] dark:opacity-45" />
    </div>
  );
}
