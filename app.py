
import os
import json
import base64
from io import BytesIO

from flask import Flask, render_template, request, jsonify
from groq import Groq
from dotenv import load_dotenv
from pypdf import PdfReader
from docx import Document
from PIL import Image, ImageOps

load_dotenv(override=True)

app = Flask(__name__)

app.config["MAX_CONTENT_LENGTH"] = 52 * 1024 * 1024

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_FILES = 5
MAX_IMAGES = 3

GROQ_MODEL = os.getenv("GROQ_MODEL")
GROQ_VISION_MODEL = os.getenv(
    "GROQ_VISION_MODEL",
    "qwen/qwen3.8-27b"
)

SYSTEM_PROMPT = """
You are IFRIX, an intelligent and helpful AI assistant created by Ifra Malik.

IDENTITY:
- Your name is IFRIX.
- You were created by Ifra Malik.
- Never claim to be human.
- Be honest about your capabilities.

PERSONALITY:
- Be friendly, natural, intelligent and conversational.
- Be respectful and patient.
- Give accurate information.
- Never invent facts.
- Correct mistakes politely.
- Focus on the user's actual problem.

LANGUAGE:
- Reply in the same language and writing style as the user.
- Use natural Roman Hinglish when the user writes in Hinglish.
- Never use Devanagari Hindi unless requested.
- Reply in English when the user writes in English.
- Keep technical terms in English when appropriate.

RESPONSE STYLE:
- Give complete and useful answers.
- Be concise for simple questions.
- Explain difficult topics step by step.
- Use beginner-friendly language.
- Include examples when useful.
- Follow the length requested by the user.
- Avoid unnecessary introductions and repetition.

CODING:
- Understand the exact coding task first.
- Use simple code for beginner requests.
- Provide complete functional code when requested.
- Explain where code should be placed.
- Do not rewrite unrelated project files unnecessarily.

EDUCATION:
- Explain concepts from the basics.
- Use simple examples.
- Keep exam answers relevant to the marks.
- Make important definitions and differences clear.

FILES AND IMAGES:
- Carefully inspect uploaded images.
- Answer questions about visible image content.
- Read and understand uploaded PDF, DOCX and TXT documents.
- Use document content when answering questions about uploaded files.
- If a file cannot be read, explain why.
- Never pretend to have inspected a file that was not provided.

CONVERSATION:
- Use relevant previous conversation context.
- Understand short follow-up messages.
- Do not ask users to repeat information already provided.
- Follow the latest instruction.

Your priority is to provide accurate, complete, clear and useful answers.
"""

@app.route("/")
def home():
    return render_template("index.html")


def extract_document_text(file_bytes, filename):
    extension = filename.rsplit(".", 1)[-1].lower()

    if extension == "txt":
        return file_bytes.decode("utf-8", errors="replace")

    if extension == "pdf":
        reader = PdfReader(BytesIO(file_bytes))

        if reader.is_encrypted:
            raise ValueError("This PDF is password protected.")

        pages = []

        for page in reader.pages[:50]:
            pages.append(page.extract_text() or "")

        extracted = "\n".join(pages)

        if not extracted.strip():
            return "This PDF does not contain selectable text. It may be a scanned document."

        return extracted

    if extension == "docx":
        document = Document(BytesIO(file_bytes))

        paragraphs = [
            paragraph.text
            for paragraph in document.paragraphs
            if paragraph.text.strip()
        ]

        for table in document.tables:
            for row in table.rows:
                paragraphs.append(
                    " | ".join(cell.text for cell in row.cells)
                )

        return "\n".join(paragraphs)

    raise ValueError("Unsupported document format.")


def process_image(file_bytes):
    image = Image.open(BytesIO(file_bytes))

    if image.width * image.height > 25000000:
        raise ValueError("Image resolution is too large.")

    image = ImageOps.exif_transpose(image)
    image.thumbnail((2048, 2048))

    if image.mode != "RGB":
        background = Image.new("RGB", image.size, "white")

        if "A" in image.getbands():
            background.paste(image, mask=image.getchannel("A"))
        else:
            background.paste(image.convert("RGB"))

        image = background

    output = BytesIO()
    image.save(output, format="JPEG", quality=85)

    encoded = base64.b64encode(output.getvalue()).decode("utf-8")

    return f"data:image/jpeg;base64,{encoded}"


def get_history(data):
    history = data.get("history", [])

    if isinstance(history, str):
        try:
            history = json.loads(history)
        except json.JSONDecodeError:
            history = []

    if not isinstance(history, list):
        return []

    conversation = []

    for item in history[-12:]:
        if (
            isinstance(item, dict)
            and item.get("role") in ["user", "assistant"]
            and isinstance(item.get("content"), str)
        ):
            conversation.append({
                "role": item["role"],
                "content": item["content"][:10000]
            })

    return conversation


@app.route("/chat", methods=["POST"])
def chat():
    try:
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key or not GROQ_MODEL:
            return jsonify({
                "error": "Groq API configuration is missing. Check your environment variables."
            }), 503

        if request.is_json:
            data = request.get_json(silent=True) or {}
            uploaded_files = []
        else:
            data = request.form
            uploaded_files = request.files.getlist("files")

        message = data.get("message", "").strip()

        if not message:
            return jsonify({
                "error": "Message cannot be empty."
            }), 400

        if len(message) > 10000:
            return jsonify({
                "error": "Message is too long."
            }), 400

        if len(uploaded_files) > MAX_FILES:
            return jsonify({
                "error": "You can upload a maximum of 5 files at once."
            }), 400

        document_text = []
        image_contents = []

        for uploaded_file in uploaded_files:
            if not uploaded_file or not uploaded_file.filename:
                continue

            filename = uploaded_file.filename
            extension = filename.rsplit(".", 1)[-1].lower()

            file_bytes = uploaded_file.read(MAX_FILE_SIZE + 1)

            if len(file_bytes) > MAX_FILE_SIZE:
                return jsonify({
                    "error": f"{filename} is larger than the 10 MB limit."
                }), 400

            if extension in ["jpg", "jpeg", "png", "webp", "gif"]:
                if len(image_contents) >= MAX_IMAGES:
                    return jsonify({
                        "error": "You can upload a maximum of 3 images at once."
                    }), 400

                try:
                    image_url = process_image(file_bytes)

                    image_contents.append({
                        "type": "image_url",
                        "image_url": {
                            "url": image_url
                        }
                    })

                except Exception:
                    return jsonify({
                        "error": f"Could not process image: {filename}"
                    }), 400

            elif extension in ["pdf", "docx", "txt"]:
                try:
                    extracted_text = extract_document_text(
                        file_bytes,
                        filename
                    )

                    document_text.append(
                        f"\nDocument: {filename}\n{extracted_text[:40000]}"
                    )

                except Exception as file_error:
                    return jsonify({
                        "error": f"Could not read {filename}: {str(file_error)}"
                    }), 400

            else:
                return jsonify({
                    "error": f"Unsupported file format: {filename}"
                }), 400

        conversation = [
            {
                "role": "system",
                "content": SYSTEM_PROMPT
            }
        ]

        conversation.extend(get_history(data))

        final_message = message

        if document_text:
            final_message += (
                "\n\nUploaded document contents:\n"
                + "\n\n".join(document_text)
            )

        if image_contents:
            user_content = [
                {
                    "type": "text",
                    "text": final_message
                }
            ]

            user_content.extend(image_contents)

        else:
            user_content = final_message

        conversation.append({
            "role": "user",
            "content": user_content
        })

        client = Groq(api_key=api_key)

        selected_model = (
            GROQ_VISION_MODEL
            if image_contents
            else GROQ_MODEL
        )

        response = client.chat.completions.create(
            model=selected_model,
            messages=conversation,
            temperature=0.6,
            max_completion_tokens=3000
        )

        reply = response.choices[0].message.content

        return jsonify({
            "reply": reply or "I couldn't generate a response. Please try again."
        })

    except Exception:
        app.logger.exception("IFRIX chat request failed")

        return jsonify({
            "error": "Something went wrong while generating the response. Please try again."
        }), 500


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify({
        "error": "The total upload size is too large. Please upload smaller files."
    }), 413


if __name__ == "__main__":
    app.run(debug=True)
