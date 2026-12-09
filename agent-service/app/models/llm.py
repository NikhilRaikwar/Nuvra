from app.config import Settings

SUPPORTED_PROVIDERS = ("openrouter", "openai", "anthropic")


def create_chat_model(settings: Settings, model_name: str):
    """The only model constructor in the proof service.

    The graph nodes are deterministic today and do not call this. When a node
    does, it has to come through here so the provider can be swapped without
    editing the node.
    """

    provider = settings.model_provider.strip().lower() or "openrouter"
    if provider not in SUPPORTED_PROVIDERS:
        raise RuntimeError(
            f"NUVRA_PROVIDER must be one of {', '.join(SUPPORTED_PROVIDERS)}. Received '{provider}'."
        )
    if provider == "openai":
        if not settings.openai_api_key:
            raise RuntimeError("OPENAI_API_KEY is not configured.")
        try:
            from langchain_openai import ChatOpenAI
        except ImportError as error:
            raise RuntimeError(
                "The OpenAI provider needs the optional extra: pip install 'nuvra-agent-service[providers]'."
            ) from error
        return ChatOpenAI(
            model=model_name,
            temperature=0,
            max_tokens=1200,
            max_retries=2,
            api_key=settings.openai_api_key,
            timeout=settings.request_timeout_seconds,
        )
    if provider == "anthropic":
        if not settings.anthropic_api_key:
            raise RuntimeError("ANTHROPIC_API_KEY is not configured.")
        try:
            from langchain_anthropic import ChatAnthropic
        except ImportError as error:
            raise RuntimeError(
                "The Anthropic provider needs the optional extra: pip install 'nuvra-agent-service[providers]'."
            ) from error
        return ChatAnthropic(
            model=model_name,
            temperature=0,
            max_tokens=1200,
            max_retries=2,
            api_key=settings.anthropic_api_key,
            timeout=settings.request_timeout_seconds,
        )
    if not settings.openrouter_api_key:
        raise RuntimeError("OPENROUTER_API_KEY is not configured.")
    from langchain_openrouter import ChatOpenRouter

    return ChatOpenRouter(
        model=model_name,
        temperature=0,
        max_tokens=1200,
        max_retries=2,
        api_key=settings.openrouter_api_key,
        app_url=settings.agent_service_url,
        app_title="Nuvra Agent Service",
        timeout=int(settings.request_timeout_seconds * 1000),
    )


def create_openrouter_model(settings: Settings, model_name: str):
    return create_chat_model(settings, model_name)
