
export function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result === 'string') {
                resolve(reader.result);
            } else {
                reject(new Error("FileReader did not return a string."));
            }
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

export async function loadImagesAsBase64(paths: string[]): Promise<Record<string, string>> {
    const assetMap: Record<string, string> = {};

    const promises = paths.map(async (path) => {
        try {
            const response = await fetch(path);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status} for path ${path}`);
            }
            const blob = await response.blob();
            const base64 = await blobToBase64(blob);

            const filename = path.split('/').pop()?.split('.').shift();
            if (filename) {
                assetMap[filename] = base64;
            }
        } catch (error) {
            console.error(`Failed to load or convert image at ${path}:`, error);
        }
    });

    await Promise.all(promises);

    return assetMap;
}
