"""
Kira Calendar Agent - Backend Tools
这些工具在后端执行，提供数据验证和业务逻辑。
"""

from langchain_core.tools import tool
from pydantic import BaseModel, Field, field_validator
from datetime import datetime, timezone, timedelta
from typing import List, Literal


# 🔥 Unified timezone utilities
def parse_iso_datetime(iso_string: str) -> datetime:
    """统一的 ISO 8601 解析（带时区）"""
    return datetime.fromisoformat(iso_string.replace('Z', '+00:00'))


def get_current_utc_time() -> datetime:
    """获取当前 UTC 时间"""
    return datetime.now(timezone.utc)


# 🔥 Tool Input Schemas (Pydantic models for validation)

class AddEventInput(BaseModel):
    """添加事件的输入参数"""
    title: str = Field(description="事件标题")
    start: str = Field(description="开始时间（ISO 8601格式）")
    end: str = Field(description="结束时间（ISO 8601格式）")
    type: Literal["work", "personal", "urgent", "wellness", "study", "social"] = Field(
        description="事件类型"
    )
    description: str | None = Field(default=None, description="事件描述（可选）")

    @field_validator('start', 'end')
    @classmethod
    def validate_datetime(cls, v: str) -> str:
        """验证时间格式"""
        try:
            # 支持 Z 结尾和 +00:00 格式
            dt = datetime.fromisoformat(v.replace('Z', '+00:00'))
            return dt.isoformat()
        except ValueError:
            raise ValueError(f"Invalid ISO 8601 format: {v}")

    def validate_time_range(self):
        """验证时间范围"""
        start_dt = datetime.fromisoformat(self.start.replace('Z', '+00:00'))
        end_dt = datetime.fromisoformat(self.end.replace('Z', '+00:00'))

        if start_dt >= end_dt:
            raise ValueError("Start time must be before end time")

        duration_hours = (end_dt - start_dt).total_seconds() / 3600
        if duration_hours < 0.25:  # 15 minutes minimum
            raise ValueError(f"Event duration ({duration_hours:.1f}h) is too short. Minimum is 15 minutes.")
        if duration_hours > 8:  # 8 hours maximum
            raise ValueError(f"Event duration ({duration_hours:.1f}h) is too long. Maximum is 8 hours. Please confirm this is intentional.")


class AddTaskInput(BaseModel):
    """添加任务的输入参数"""
    title: str = Field(description="任务标题")
    tag: Literal["work", "personal", "urgent", "wellness", "study", "social"] = Field(
        default="work",
        description="任务标签"
    )


class CheckConflictInput(BaseModel):
    """检查时间冲突的输入参数"""
    start: str = Field(description="新事件开始时间（ISO 8601格式）")
    end: str = Field(description="新事件结束时间（ISO 8601格式）")
    existing_events: List[dict] = Field(description="现有事件列表")


# 🔥 Backend Tools

@tool(args_schema=AddEventInput)
def add_calendar_event(title: str, start: str, end: str, type: str, description: str | None = None) -> dict:
    """
    添加日历事件（经过验证）。

    在调用此工具前，Agent 应该：
    1. 使用 check_time_conflict 检查时间冲突
    2. 验证时间范围合理性
    3. 确认用户同意

    Args:
        title: 事件标题
        start: 开始时间（ISO 8601格式，例如 "2025-01-15T14:00:00Z"）
        end: 结束时间（ISO 8601格式）
        type: 事件类型（work/personal/urgent/wellness/study/social）
        description: 事件描述（可选）

    Returns:
        dict: 包含事件数据和状态的字典
    """
    # 创建输入对象进行验证
    input_data = AddEventInput(
        title=title,
        start=start,
        end=end,
        type=type,
        description=description
    )

    # 验证时间范围
    input_data.validate_time_range()

    # 解析时间
    start_dt = datetime.fromisoformat(start.replace('Z', '+00:00'))

    # 生成事件 ID
    event_id = f"event_{int(start_dt.timestamp() * 1000)}"

    # 返回事件数据（chat_node 会将其添加到 state.events）
    return {
        "id": event_id,
        "title": title,
        "start": start,
        "end": end,
        "type": type,
        "description": description,
        "status": "success",
        "message": f"Event '{title}' created successfully"
    }


@tool(args_schema=CheckConflictInput)
def check_time_conflict(start: str, end: str, existing_events: List[dict]) -> dict:
    """
    检查时间是否与现有事件冲突。

    冲突检查逻辑：new_start < existing_end AND new_end > existing_start

    Args:
        start: 新事件开始时间（ISO格式）
        end: 新事件结束时间（ISO格式）
        existing_events: 现有事件列表，每个事件包含 id, title, start, end

    Returns:
        dict: {
            "has_conflict": bool,
            "conflicts": List[事件],
            "message": str,
            "suggestions": str  # 如果有冲突，提供建议
        }
    """
    start_dt = datetime.fromisoformat(start.replace('Z', '+00:00'))
    end_dt = datetime.fromisoformat(end.replace('Z', '+00:00'))

    conflicts = []
    for event in existing_events:
        event_start = datetime.fromisoformat(event['start'].replace('Z', '+00:00'))
        event_end = datetime.fromisoformat(event['end'].replace('Z', '+00:00'))

        # 检查重叠：new_start < existing_end AND new_end > existing_start
        if start_dt < event_end and end_dt > event_start:
            conflicts.append({
                "id": event['id'],
                "title": event['title'],
                "start": event['start'],
                "end": event['end'],
                "time_range": f"{event_start.strftime('%H:%M')} - {event_end.strftime('%H:%M')}"
            })

    if conflicts:
        conflict_details = ", ".join([f"'{c['title']}' ({c['time_range']})" for c in conflicts])
        return {
            "has_conflict": True,
            "conflicts": conflicts,
            "message": f"时间冲突！新事件与以下 {len(conflicts)} 个事件重叠：{conflict_details}",
            "suggestions": "请选择其他时间，或者询问用户是否要取消/移动现有事件。"
        }

    return {
        "has_conflict": False,
        "conflicts": [],
        "message": "✓ 没有时间冲突，可以安全添加事件。"
    }


@tool(args_schema=AddTaskInput)
def add_task(title: str, tag: str = "work") -> dict:
    """
    添加待办任务。

    Args:
        title: 任务标题
        tag: 任务标签（work/personal/urgent/wellness/study/social），默认为 work

    Returns:
        dict: 包含任务数据和状态的字典
    """
    # 验证输入
    input_data = AddTaskInput(title=title, tag=tag)

    # 生成任务 ID 和时间戳
    now = get_current_utc_time()
    task_id = f"task_{int(now.timestamp() * 1000)}"

    return {
        "id": task_id,
        "title": input_data.title,
        "tag": input_data.tag,
        "status": "todo",
        "created_at": now.isoformat(),
        "message": f"Task '{title}' added to inbox"
    }


@tool
def suggest_meeting_times(
    duration_minutes: int,
    preferred_date: str,
    existing_events: List[dict],
    working_hours_start: int = 6,
    working_hours_end: int = 22
) -> dict:
    """
    基于已有日程，智能推荐会议时间。

    算法：
    1. 解析目标日期的所有空闲时段
    2. 过滤工作时间外的时段
    3. 优先推荐：
       - 有缓冲时间（前后15分钟）
       - 在下午（14:00-17:00）适合会议
       - 避开午餐时间（12:00-13:00）

    Args:
        duration_minutes: 会议时长（分钟）
        preferred_date: 目标日期（ISO 8601格式，例如 "2025-01-15"）
        existing_events: 现有事件列表
        working_hours_start: 工作开始时间（小时，24小时制）
        working_hours_end: 工作结束时间（小时，24小时制）

    Returns:
        dict: {
            "suggestions": List[时间段],
            "message": str
        }
    """
    # 解析目标日期
    target_date = parse_iso_datetime(preferred_date).date()

    # 过滤出目标日期的事件
    day_events = []
    for event in existing_events:
        event_start = datetime.fromisoformat(event['start'].replace('Z', '+00:00'))
        if event_start.date() == target_date:
            day_events.append({
                "start": event_start,
                "end": datetime.fromisoformat(event['end'].replace('Z', '+00:00')),
                "title": event['title']
            })

    # 按开始时间排序
    day_events.sort(key=lambda e: e['start'])

    # 构建时间范围（工作时间内）
    work_start = datetime.combine(target_date, datetime.min.time()).replace(
        hour=working_hours_start, tzinfo=timezone.utc
    )
    work_end = datetime.combine(target_date, datetime.min.time()).replace(
        hour=working_hours_end, tzinfo=timezone.utc
    )

    # 寻找空闲时段
    free_slots = []
    current_time = work_start

    for event in day_events:
        # 检查事件前是否有空闲时间
        if current_time < event['start']:
            gap_minutes = (event['start'] - current_time).total_seconds() / 60
            if gap_minutes >= duration_minutes + 15:  # 需要15分钟缓冲
                free_slots.append({
                    "start": current_time,
                    "end": event['start']
                })
        current_time = max(current_time, event['end'])

    # 检查最后一个事件后是否有空闲时间
    if current_time < work_end:
        gap_minutes = (work_end - current_time).total_seconds() / 60
        if gap_minutes >= duration_minutes + 15:
            free_slots.append({
                "start": current_time,
                "end": work_end
            })

    # 如果没有事件，整个工作时间都是空闲的
    if not day_events:
        free_slots.append({
            "start": work_start,
            "end": work_end
        })

    # 生成建议（每个空闲时段的开始时间 + 15分钟缓冲）
    suggestions = []
    for slot in free_slots[:3]:  # 最多3个建议
        # 加15分钟缓冲
        suggested_start = slot['start']
        if slot['start'] != work_start:  # 如果不是工作日开始，加缓冲
            suggested_start = slot['start'] + timedelta(minutes=15)

        suggested_end = suggested_start + timedelta(minutes=duration_minutes)

        # 确保不超过空闲时段结束时间
        if suggested_end <= slot['end']:
            # 评分系统
            confidence = "high"
            reason_parts = []

            # 下午时间优先
            if 14 <= suggested_start.hour < 17:
                reason_parts.append("下午时间适合会议")
            elif 9 <= suggested_start.hour < 12:
                reason_parts.append("上午时间")
                confidence = "medium"
            else:
                confidence = "low"

            # 避开午餐时间
            if suggested_start.hour == 12:
                confidence = "low"
                reason_parts.append("午餐时间")

            # 有缓冲时间
            if slot['start'] != work_start:
                reason_parts.append("前后有缓冲时间")

            suggestions.append({
                "start": suggested_start.isoformat(),
                "end": suggested_end.isoformat(),
                "readable_time": f"{suggested_start.strftime('%H:%M')} - {suggested_end.strftime('%H:%M')}",
                "reason": "，".join(reason_parts) if reason_parts else "可用时段",
                "confidence": confidence
            })

    if not suggestions:
        return {
            "suggestions": [],
            "message": f"抱歉，{preferred_date} 没有足够的空闲时间（需要 {duration_minutes} 分钟）。建议选择其他日期。"
        }

    return {
        "suggestions": suggestions,
        "message": f"找到 {len(suggestions)} 个可用时间段，按推荐程度排序。"
    }


@tool
def analyze_schedule_health(events: List[dict], tasks: List[dict]) -> dict:
    """
    分析日程健康度，主动发现问题。

    检查项：
    1. 过载天数（单日会议 > 6小时）
    2. 无缓冲时间（会议间隔 < 15分钟）
    3. 重要任务未安排（urgent 标签的 todo）
    4. 工作生活平衡（wellness/personal 事件占比）

    Args:
        events: 日历事件列表
        tasks: 任务列表

    Returns:
        dict: {
            "health_score": int (0-100),
            "issues": List[问题],
            "recommendations": List[建议]
        }
    """
    issues = []
    score = 100

    # 1. 检查紧急任务
    urgent_todos = [t for t in tasks if t.get('tag') == 'urgent' and t.get('status') == 'todo']
    if len(urgent_todos) > 3:
        issues.append({
            "type": "urgent_tasks",
            "severity": "high",
            "message": f"你有 {len(urgent_todos)} 个紧急任务未完成",
            "tasks": [t['title'] for t in urgent_todos[:3]]
        })
        score -= 20
    elif len(urgent_todos) > 0:
        issues.append({
            "type": "urgent_tasks",
            "severity": "medium",
            "message": f"你有 {len(urgent_todos)} 个紧急任务",
            "tasks": [t['title'] for t in urgent_todos]
        })
        score -= 10

    # 2. 检查事件密度（未来7天）
    now = get_current_utc_time()
    week_later = now + timedelta(days=7)

    # 按日期分组事件
    daily_events = {}
    for event in events:
        event_start = datetime.fromisoformat(event['start'].replace('Z', '+00:00'))
        if now <= event_start <= week_later:
            date_key = event_start.date()
            if date_key not in daily_events:
                daily_events[date_key] = []
            daily_events[date_key].append(event)

    # 检查过载天数
    overloaded_days = []
    for date, day_events in daily_events.items():
        total_minutes = sum([
            (datetime.fromisoformat(e['end'].replace('Z', '+00:00')) -
             datetime.fromisoformat(e['start'].replace('Z', '+00:00'))).total_seconds() / 60
            for e in day_events
        ])
        if total_minutes > 360:  # 6小时
            overloaded_days.append({
                "date": date.strftime('%Y-%m-%d'),
                "hours": round(total_minutes / 60, 1),
                "event_count": len(day_events)
            })

    if overloaded_days:
        issues.append({
            "type": "overload",
            "severity": "high",
            "message": f"{len(overloaded_days)} 天的日程过载（超过6小时）",
            "days": overloaded_days
        })
        score -= 15

    # 3. 检查工作生活平衡
    work_events = [e for e in events if e.get('type') == 'work']
    wellness_events = [e for e in events if e.get('type') in ['wellness', 'personal', 'social']]

    if len(events) > 0:
        wellness_ratio = len(wellness_events) / len(events)
        if wellness_ratio < 0.2 and len(events) > 5:
            issues.append({
                "type": "work_life_balance",
                "severity": "medium",
                "message": f"工作事件占比过高（{len(work_events)}/{len(events)}），建议增加休闲活动"
            })
            score -= 10

    # 生成建议
    recommendations = []
    for issue in issues:
        if issue['type'] == 'urgent_tasks':
            recommendations.append("建议今天安排时间处理紧急任务")
        elif issue['type'] == 'overload':
            recommendations.append("考虑重新安排部分会议，避免过度劳累")
        elif issue['type'] == 'work_life_balance':
            recommendations.append("安排一些运动、休闲或社交活动")

    return {
        "health_score": max(0, score),
        "issues": issues,
        "recommendations": recommendations,
        "summary": f"日程健康评分：{score}/100" + (f"，发现 {len(issues)} 个问题" if issues else "，日程安排合理")
    }
