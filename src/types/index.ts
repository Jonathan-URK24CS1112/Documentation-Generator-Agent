export interface UploadedFile {
  file: File;
  id: string;
  name: string;
  size: number;
  lang: string;
}

export type GenerateStatus = "idle" | "generating" | "done" | "error";
