/** @format */

import { moveBlogImageToPublish } from "../../api/supabase/uploadImages";

jest.mock("../../api/supabase/supabase", () => {
  const storageBucket = {
    list: jest.fn(),
    move: jest.fn(),
    getPublicUrl: jest.fn((filePath: string) => ({
      data: {
        publicUrl: `https://storage.example/storage/v1/object/public/blog-images/${filePath}`,
      },
    })),
  };

  return {
    __esModule: true,
    default: {
      storage: {
        from: jest.fn(() => storageBucket),
      },
    },
    storageBucket,
  };
});

const mockStorageBucket =
  jest.requireMock("../../api/supabase/supabase").storageBucket;

describe("moveBlogImageToPublish", () => {
  const tempUrl =
    "https://storage.example/storage/v1/object/public/blog-images/user-1/blog-1/temp/image.jpg";
  const publishedUrl =
    "https://storage.example/storage/v1/object/public/blog-images/user-1/blog-1/publish/image.jpg";

  beforeEach(() => {
    process.env.SUPABASE_URL = "https://storage.example";
    mockStorageBucket.list.mockReset();
    mockStorageBucket.move.mockReset();
    mockStorageBucket.getPublicUrl.mockClear();
  });

  it("moves a temp image and returns its publish URL", async () => {
    mockStorageBucket.list.mockResolvedValue({ data: [], error: null });
    mockStorageBucket.move.mockResolvedValue({ error: null });

    await expect(
      moveBlogImageToPublish("user-1", "blog-1", tempUrl),
    ).resolves.toBe(publishedUrl);

    expect(mockStorageBucket.move).toHaveBeenCalledWith(
      "user-1/blog-1/temp/image.jpg",
      "user-1/blog-1/publish/image.jpg",
    );
  });

  it("returns the existing publish URL without moving it again", async () => {
    mockStorageBucket.list.mockResolvedValue({
      data: [{ name: "image.jpg" }],
      error: null,
    });

    await expect(
      moveBlogImageToPublish("user-1", "blog-1", tempUrl),
    ).resolves.toBe(publishedUrl);

    expect(mockStorageBucket.move).not.toHaveBeenCalled();
  });

  it("does not move images outside this user's Supabase blog folder", async () => {
    await expect(
      moveBlogImageToPublish(
        "user-1",
        "blog-1",
        "https://images.example/image.jpg",
      ),
    ).resolves.toBeNull();

    expect(mockStorageBucket.move).not.toHaveBeenCalled();
  });
});
