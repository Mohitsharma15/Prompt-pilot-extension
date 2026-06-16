from PIL import Image, ImageDraw, ImageFont
import os

def create_icon(size, filename):
    # Create a purple image with transparency
    img = Image.new('RGBA', (size, size), color=(0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    
    # Draw a rounded purple rectangle for the background
    radius = size // 6
    d.rounded_rectangle([0, 0, size, size], radius, fill=(138, 43, 226, 255))
    
    # Draw cyan inner border
    d.rounded_rectangle([0, 0, size-1, size-1], radius, outline=(0, 255, 255, 255), width=max(1, size // 32))
    
    # Try to draw "PP" text
    try:
        # Use default font if available, scale it by size
        font = ImageFont.load_default()
        if hasattr(font, 'getbbox'):
            bbox = font.getbbox("P")
            w = bbox[2] - bbox[0]
            h = bbox[3] - bbox[1]
            d.text(((size - w)/2, (size - h)/2), "P", font=font, fill=(255, 255, 255, 255))
    except Exception:
        # Fallback to the original cyan rectangle if text drawing fails
        margin = size // 5
        d.rectangle([margin, margin, size - margin, size - margin], outline=(0, 255, 255, 255), width=max(1, size // 16))
    
    img.save(filename)
    print(f"Created {filename}")

if __name__ == "__main__":
    # Dynamically resolve directory relative to this script
    script_dir = os.path.dirname(os.path.abspath(__file__))
    out_dir = os.path.join(script_dir, "icons")
    os.makedirs(out_dir, exist_ok=True)
    
    create_icon(16, os.path.join(out_dir, "icon-16.png"))
    create_icon(48, os.path.join(out_dir, "icon-48.png"))
    create_icon(128, os.path.join(out_dir, "icon-128.png"))
    print("All icons generated successfully.")
