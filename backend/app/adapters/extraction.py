from abc import ABC, abstractmethod


class ExtractionAdapter(ABC):
    @abstractmethod
    def extract_text(self, raw_input: str) -> str:
        """Extract analyzable text from raw input or image placeholder."""


class MockOCRAdapter(ExtractionAdapter):
    def extract_text(self, raw_input: str) -> str:
        return raw_input.strip()


def get_extraction_adapter(provider: str = "mock_ocr") -> ExtractionAdapter:
    return MockOCRAdapter()