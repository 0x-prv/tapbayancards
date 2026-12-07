export type GalleryUploadJobState = "pending" | "uploading" | "uploaded" | "failed";
export type GalleryUploadJobSummary = { fileName: string; state: GalleryUploadJobState };

export function getGalleryUploadBlockers(jobs: GalleryUploadJobSummary[]): string[] {
  return jobs.filter((job) => job.state === "failed").map((job) => job.fileName);
}

export function hasGalleryUploadsInProgress(jobs: GalleryUploadJobSummary[]): boolean {
  return jobs.some((job) => job.state === "pending" || job.state === "uploading");
}
