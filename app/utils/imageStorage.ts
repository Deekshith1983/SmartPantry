import { Directory, File, Paths } from "expo-file-system";

const groceryPhotosDirectory = new Directory(Paths.document, "grocery-photos");

function getImageExtension(
  fileName?: string | null,
  mimeType?: string | null,
): string {
  const extension = fileName?.match(/\.(jpg|jpeg|png|webp|heic)$/i)?.[0];

  if (extension) {
    return extension.toLowerCase();
  }

  switch (mimeType) {
    case "image/png":
      return ".png";
    case "image/webp":  
      return ".webp";
    case "image/heic":
      return ".heic";
    default:
      return ".jpg";
  }
}

export async function saveGroceryPhoto(
  sourceUri: string,
  fileName?: string | null,
  mimeType?: string | null,
): Promise<string> {
  
  groceryPhotosDirectory.create({
    idempotent: true,
    intermediates: true,
  });

  const extension = getImageExtension(fileName, mimeType);

  const destination = new File(
    groceryPhotosDirectory,
    `grocery_${Date.now()}_${Math.random().toString(36).slice(2)}${extension}`,
  );

  const source = new File(sourceUri);

  await source.copy(destination);

  return destination.uri;
}

export function deleteGroceryPhoto(uri: string | null): void {
  if (!uri || !uri.startsWith(groceryPhotosDirectory.uri)) {
    return;
  }

  const file = new File(uri);

  if (file.exists) {
    file.delete();
  }
}
