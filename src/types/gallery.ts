export type GalleryPhoto = {
  id: string;
  storageKey: string;
  imageUrl: string;
  caption: string;
  sortOrder: number;
  width: number;
  height: number;
  staged?: boolean;
};

export type GalleryAlbum = {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  coverPhotoId: string | null;
  photos: GalleryPhoto[];
};

export type GalleryAlbumSummary = {
  id: string;
  title: string;
  description: string;
  sortOrder: number;
  photoCount: number;
  coverPhotoId: string | null;
  coverImageUrl: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
};

export type GalleryPreviewPhoto = {
  id: string;
  albumId: string;
  imageUrl: string;
  caption: string;
  width: number;
  height: number;
};

export const GALLERY_MAX_ALBUMS = 10;
export const GALLERY_MAX_PHOTOS = 100;
export const GALLERY_MAX_BATCH = 20;
export const GALLERY_MAX_EDGE = 1600;
export const GALLERY_MAX_OUTPUT_BYTES = 768 * 1024;
