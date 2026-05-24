import pytest
import numpy as np
from unittest.mock import MagicMock, patch
from src.services.scorer import ONNXRunner

class DummySession:
    def __init__(self):
        # Mock inputs and outputs
        inp = MagicMock()
        inp.name = "input_name"
        out = MagicMock()
        out.name = "output_name"
        
        self.inputs = [inp]
        self.outputs = [out]

    def get_inputs(self):
        return self.inputs

    def get_outputs(self):
        return self.outputs

    def run(self, output_names, input_feed):
        # Return a mock probability array matching XGBoost output format: [[prob_class_0, prob_class_1]]
        return [np.array([[0.1, 0.9]], dtype=np.float32)]

@pytest.fixture
def mock_ort_session():
    with patch('onnxruntime.InferenceSession', return_value=DummySession()) as mock:
        yield mock

def test_feature_alignment(mock_ort_session):
    expected_features = ["f1", "f2", "f3"]
    runner = ONNXRunner("dummy_path.onnx", expected_features)
    
    # Test dictionary with exact features
    raw_features = {"f1": 1.0, "f2": 2.0, "f3": 3.0}
    aligned = runner.align_features(raw_features)
    
    assert aligned.shape == (1, 3)
    np.testing.assert_array_equal(aligned, np.array([[1.0, 2.0, 3.0]], dtype=np.float32))

def test_missing_feature_imputation(mock_ort_session):
    expected_features = ["f1", "f2", "f3"]
    runner = ONNXRunner("dummy_path.onnx", expected_features)
    
    # Test dictionary missing 'f2'
    raw_features = {"f1": 1.0, "f3": 3.0}
    aligned = runner.align_features(raw_features)
    
    # 'f2' should be imputed as 0.0
    np.testing.assert_array_equal(aligned, np.array([[1.0, 0.0, 3.0]], dtype=np.float32))

def test_extra_features_ignored(mock_ort_session):
    expected_features = ["f1", "f2"]
    runner = ONNXRunner("dummy_path.onnx", expected_features)
    
    # Test dictionary with extra feature 'f3'
    raw_features = {"f1": 1.0, "f2": 2.0, "f3": 99.0}
    aligned = runner.align_features(raw_features)
    
    # 'f3' should be ignored
    np.testing.assert_array_equal(aligned, np.array([[1.0, 2.0]], dtype=np.float32))

def test_prediction_extraction(mock_ort_session):
    expected_features = ["f1"]
    runner = ONNXRunner("dummy_path.onnx", expected_features)
    
    score, latency = runner.predict({"f1": 1.0})
    
    # DummySession returns [[[0.1, 0.9]]], so prob of class 1 is 0.9
    assert score == pytest.approx(0.9)
    assert latency >= 0.0
