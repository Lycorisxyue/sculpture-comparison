"""MCP tool and client for producing a portable Blender stage from an assembly."""
import asyncio
import json
import os
import subprocess
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
JOBS = ROOT / "runtime-settings" / "mcp-jobs"
ROOMS = {"sculpture_exhibition", "museum_of_ethnography"}


def blender_executable():
    candidates = [Path(os.environ["SCULPTURE_BLENDER_EXE"])] if os.environ.get("SCULPTURE_BLENDER_EXE") else []
    for drive in ("C:/", "D:/"):
        folder = Path(drive) / "Program Files/Blender Foundation"
        candidates.extend(sorted(folder.glob("Blender */blender.exe"), reverse=True))
    path = next((item for item in candidates if item.is_file()), None)
    if path is None:
        raise RuntimeError("Blender was not found. Set SCULPTURE_BLENDER_EXE to blender.exe.")
    return path


def stage_assembly(job: str, room: str) -> dict:
    """Import a queued assembly GLB, pack its materials and a museum HDR in a blend."""
    if uuid.UUID(job).hex != job or room not in ROOMS:
        raise ValueError("Unknown assembly job or room.")
    folder = JOBS / job
    source = folder / "assembly.glb"
    target = folder / "Museum_Assembly.blend"
    hdr = ROOT / "static/environments" / (room + ".hdr")
    output = subprocess.run(
        [str(blender_executable()), "--background", "--factory-startup", "--python-exit-code", "1",
         "--python", str(ROOT / "stage_in_blender.py"), "--", str(source), str(hdr), str(target)],
        capture_output=True, encoding="utf-8", errors="replace", timeout=120,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if output.returncode or not target.is_file():
        raise RuntimeError((output.stderr or output.stdout)[-1500:] or "Blender could not create the scene.")
    return {"url": "/blender-project?job=" + job, "bytes": target.stat().st_size}


async def call_stage(glb, room):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    job = uuid.uuid4().hex
    directory = JOBS / job
    directory.mkdir(parents=True)
    (directory / "assembly.glb").write_bytes(glb)
    server = StdioServerParameters(command=sys.executable, args=[str(Path(__file__).resolve())])
    async with asyncio.timeout(145):
        async with stdio_client(server) as (reader, writer):
            async with ClientSession(reader, writer) as session:
                await session.initialize()
                response = await session.call_tool("stage_assembly", {"job": job, "room": room})
                if response.is_error:
                    raise RuntimeError(response.content[0].text)
                return response.structured_content or json.loads(response.content[0].text)


if __name__ == "__main__":
    from mcp.server.mcpserver import MCPServer

    mcp = MCPServer("Sculpture Comparison Blender")
    mcp.tool()(stage_assembly)
    mcp.run()



